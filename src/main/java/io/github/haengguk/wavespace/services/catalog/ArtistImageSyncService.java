package io.github.haengguk.wavespace.services.catalog;

import io.github.haengguk.wavespace.config.CatalogConfig;
import io.github.haengguk.wavespace.config.FanartProperties;
import io.github.haengguk.wavespace.config.WikimediaProperties;
import io.github.haengguk.wavespace.models.Artist;
import io.github.haengguk.wavespace.models.ArtistAlias;
import io.github.haengguk.wavespace.models.ArtistAliasSource;
import io.github.haengguk.wavespace.models.ArtistImageStatus;
import io.github.haengguk.wavespace.models.MbidSource;
import io.github.haengguk.wavespace.repositories.ArtistAliasRepository;
import io.github.haengguk.wavespace.repositories.ArtistRepository;
import io.github.haengguk.wavespace.services.catalog.ArtistImageWriter.AliasCandidate;
import io.github.haengguk.wavespace.services.catalog.ArtistImageWriter.ArtistLookup;
import io.github.haengguk.wavespace.services.catalog.ArtistImageWriter.BannerLookup;
import io.github.haengguk.wavespace.services.catalog.ArtistImageWriter.FanartLookup;
import io.github.haengguk.wavespace.services.catalog.ArtistImageWriter.ImageLookup;
import io.github.haengguk.wavespace.services.catalog.ArtistImageWriter.InfoLookup;
import io.github.haengguk.wavespace.services.catalog.ArtistImageWriter.MbidLookup;
import io.github.haengguk.wavespace.services.catalog.FanartTvClient.ArtistImages;
import io.github.haengguk.wavespace.services.catalog.MusicBrainzClient.ArtistCandidate;
import io.github.haengguk.wavespace.services.catalog.WikimediaClient.CommonsFile;
import io.github.haengguk.wavespace.services.catalog.WikidataInfoParser.InfoClaims;
import io.github.haengguk.wavespace.services.catalog.WikidataInfoParser.RelatedEntity;
import io.github.haengguk.wavespace.services.catalog.WikimediaClient.WikidataEntity;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.annotation.Qualifier;
import org.springframework.data.domain.PageRequest;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Propagation;
import org.springframework.transaction.annotation.Transactional;

import java.time.LocalDateTime;
import java.util.ArrayList;
import java.util.HashSet;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.Set;
import java.util.concurrent.atomic.AtomicBoolean;
import java.util.stream.Stream;

// 아티스트 사진·배경·별칭·정보 카드를 위키데이터 P2850 ID로 찾고, 없으면 MBID(P434)로 찾아 반영. 이름만으로는 맞추지 않음
// MBID는 위키데이터 P434를 먼저 쓰고, 없으면 MusicBrainz의 Apple Music 링크 관계로 보완.
// 링크도 없으면 MusicBrainz 이름 검색 후보 가운데 음반 제목이 겹치는 아티스트 하나만 채택
// Fanart.tv는 키가 있을 때만 그 MBID로 조회하고, 위키미디어 결과와 따로 저장
// 외부 호출은 트랜잭션 밖에서 하고, 결과는 아티스트마다 짧은 트랜잭션으로 저장
// 정기 배치와 아티스트 화면의 즉시 수집이 같은 조회 순서를 씀. 화면에 보일 사진을 정하는 1차 조회 뒤 배경·정보 카드·별칭의 2차 조회.
// 즉시 수집은 1차 결과를 먼저 저장해 사진부터 보이게 하고, 정기 배치는 두 결과를 합쳐 한 번에 저장
@Slf4j
@Service
public class ArtistImageSyncService {

    // interrupted: 조회 실패로 남은 아티스트를 다음 실행으로 넘김. skipReason이 있으면 실행하지 않음
    // found·none은 위키미디어 프로필 사진, banners는 위키미디어 배경, fanart는 Fanart.tv 이미지를 찾은 수
    public record SyncResult(int checked, int found, int none, int withMusicbrainzId, int banners, int fanart,
            boolean interrupted, String skipReason) {

        static SyncResult skipped(String reason) {
            return new SyncResult(0, 0, 0, 0, 0, 0, false, reason);
        }
    }

    // 한 번의 실행 동안만 유지하는 상태. MusicBrainz·Fanart.tv가 실패하면 그 실행의 나머지는 해당 출처를 건너뜀
    private static final class RunState {
        private final boolean wikimediaEnabled;
        private boolean musicBrainzAvailable;
        private boolean fanartAvailable;

        private RunState(boolean wikimediaEnabled, boolean musicBrainzAvailable, boolean fanartAvailable) {
            this.wikimediaEnabled = wikimediaEnabled;
            this.musicBrainzAvailable = musicBrainzAvailable;
            this.fanartAvailable = fanartAvailable;
        }
    }

    // MusicBrainz 이름 검색은 초당 1회 한도라, 아티스트 한 명에 검색 2번과 음반 대조 2명까지
    private static final int MAX_NAME_SEARCHES = 2;
    private static final int MAX_TITLE_CHECKS = 2;

    private final ArtistRepository artistRepository;
    private final ArtistAliasRepository artistAliasRepository;
    private final ArtistImageWriter writer;
    private final ArtistRegistrar registrar;
    private final WikimediaClient wikimediaClient;
    private final ThrottledCaller wikimediaCaller;
    private final MusicBrainzClient musicBrainzClient;
    private final ThrottledCaller musicBrainzCaller;
    private final FanartTvClient fanartClient;
    private final ThrottledCaller fanartCaller;
    private final WikimediaProperties properties;
    private final FanartProperties fanartProperties;
    private final AtomicBoolean running = new AtomicBoolean(false);

    public ArtistImageSyncService(
            ArtistRepository artistRepository,
            ArtistAliasRepository artistAliasRepository,
            ArtistImageWriter writer,
            ArtistRegistrar registrar,
            WikimediaClient wikimediaClient,
            @Qualifier(CatalogConfig.WIKIMEDIA_CALLER) ThrottledCaller wikimediaCaller,
            MusicBrainzClient musicBrainzClient,
            @Qualifier(CatalogConfig.MUSICBRAINZ_CALLER) ThrottledCaller musicBrainzCaller,
            FanartTvClient fanartClient,
            @Qualifier(CatalogConfig.FANART_CALLER) ThrottledCaller fanartCaller,
            WikimediaProperties properties,
            FanartProperties fanartProperties) {
        this.artistRepository = artistRepository;
        this.artistAliasRepository = artistAliasRepository;
        this.writer = writer;
        this.registrar = registrar;
        this.wikimediaClient = wikimediaClient;
        this.wikimediaCaller = wikimediaCaller;
        this.musicBrainzClient = musicBrainzClient;
        this.musicBrainzCaller = musicBrainzCaller;
        this.fanartClient = fanartClient;
        this.fanartCaller = fanartCaller;
        this.properties = properties;
        this.fanartProperties = fanartProperties;
    }

    // 위키미디어 User-Agent나 Fanart.tv 키 중 하나라도 있어야 수집 가능
    public boolean canCollect() {
        return properties.configured() || fanartClient.configured();
    }

    // 지금 설정으로 새로 알아낼 것이 남은 아티스트. Fanart.tv는 MBID가 있어야 조회 가능
    public boolean needsCollection(Artist artist) {
        boolean wikimediaPending = properties.configured()
                && (artist.getImageStatus() == ArtistImageStatus.PENDING
                        || artist.getBannerStatus() == ArtistImageStatus.PENDING
                        || artist.getInfoStatus() == ArtistImageStatus.PENDING
                        || (artist.getMbidCheckedAt() == null && artist.getMbidSource() != MbidSource.MANUAL));
        boolean fanartPending = fanartClient.configured() && artist.getMusicbrainzId() != null
                && artist.getFanartStatus() == ArtistImageStatus.PENDING;
        return wikimediaPending || fanartPending;
    }

    // 1차 조회 결과와 2차 조회에 넘길 위키데이터 항목. complete면 2차 조회 없음(위키미디어를 쓰지 않는 경우).
    // profileDeferred면 Fanart.tv 사진이 화면에 쓰여 위키미디어 프로필 사진 확인을 2차로 미룬 상태.
    // mbidToTrace는 2차에서 위키데이터 항목을 찾을 MBID. 이미 찾았거나 찾을 수 없으면 null
    record FirstStage(ArtistLookup lookup, Optional<WikidataEntity> entity, String wikidataId,
            String mbidToTrace, boolean profileDeferred, boolean complete) {
    }

    // 1차 저장을 마친 아티스트의 남은 2차 작업. 즉시 수집 큐가 다른 아티스트를 먼저 처리하려고 뒤로 미룰 수 있음
    public static final class RestOfSync {
        private final Long artistId;
        private final Artist artist;
        private final FirstStage first;

        RestOfSync(Long artistId, Artist artist, FirstStage first) {
            this.artistId = artistId;
            this.artist = artist;
            this.first = first;
        }

        public Long artistId() {
            return artistId;
        }
    }

    // 아티스트 화면의 즉시 수집용 한 명 조회. 1차 결과를 먼저 저장하고 2차 결과를 이어서 저장.
    // 2차 조회가 실패해도 1차 저장분은 유지하고 false
    @Transactional(propagation = Propagation.NEVER)
    public boolean syncArtist(Long artistId) {
        FirstResult first = runFirst(artistId);
        return first.saved() && (first.rest() == null || syncRest(first.rest()));
    }

    // 화면에 보일 사진까지만 저장하고 남은 2차 작업을 돌려줌. 남은 작업이 없거나 실패하면 빈 값
    @Transactional(propagation = Propagation.NEVER)
    public Optional<RestOfSync> syncFirst(Long artistId) {
        return Optional.ofNullable(runFirst(artistId).rest());
    }

    // saved: 1차 저장 성공 여부, rest: 남은 2차 작업(없으면 null)
    private record FirstResult(boolean saved, RestOfSync rest) {
    }

    private FirstResult runFirst(Long artistId) {
        if (!canCollect()) {
            return new FirstResult(false, null);
        }
        Optional<Artist> artist = artistRepository.findById(artistId);
        if (artist.isEmpty()) {
            return new FirstResult(false, null);
        }
        try {
            FirstStage first = lookUpFirst(artist.get(), newRunState());
            writer.record(artistId, first.lookup(), LocalDateTime.now());
            return new FirstResult(true, first.complete() ? null : new RestOfSync(artistId, artist.get(), first));
        } catch (RuntimeException e) {
            log.warn("아티스트 사진 즉시 수집 실패: {}", e.getClass().getSimpleName());
            return new FirstResult(false, null);
        }
    }

    // 배경·정보 카드·별칭 등 남은 2차 저장. 실패해도 1차 저장분은 유지하고 false
    @Transactional(propagation = Propagation.NEVER)
    public boolean syncRest(RestOfSync rest) {
        try {
            writer.record(rest.artistId, lookUpRest(rest.artist, rest.first), LocalDateTime.now());
            return true;
        } catch (RuntimeException e) {
            log.warn("아티스트 사진 즉시 수집 실패: {}", e.getClass().getSimpleName());
            return false;
        }
    }

    private RunState newRunState() {
        return new RunState(properties.configured(), musicBrainzClient.configured(), fanartClient.configured());
    }

    @Transactional(propagation = Propagation.NEVER)
    public SyncResult syncImages() {
        if (!canCollect()) {
            log.warn("WIKIMEDIA_USER_AGENT와 FANART_API_KEY가 모두 없어 아티스트 사진 수집을 건너뜁니다.");
            return SyncResult.skipped("WIKIMEDIA_USER_AGENT와 FANART_API_KEY가 없어 건너뜀");
        }
        if (!running.compareAndSet(false, true)) {
            log.warn("아티스트 사진 수집이 이미 실행 중이어서 건너뜁니다.");
            return SyncResult.skipped(CatalogSyncService.ALREADY_RUNNING);
        }
        int checked = 0;
        int found = 0;
        int none = 0;
        int withMusicbrainzId = 0;
        int banners = 0;
        int fanart = 0;
        boolean interrupted = false;
        RunState state = newRunState();
        if (!state.wikimediaEnabled) {
            log.info("WIKIMEDIA_USER_AGENT가 없어 MBID가 있는 아티스트의 Fanart.tv 이미지만 확인합니다.");
        } else if (!state.musicBrainzAvailable) {
            log.info("MUSICBRAINZ_USER_AGENT가 없어 MBID는 위키데이터 값만 사용합니다.");
        }
        if (!state.fanartAvailable) {
            log.info("FANART_API_KEY가 없어 Fanart.tv 이미지는 확인하지 않습니다.");
        }
        try {
            int registered = registrar.registerNewArtists(properties.maxArtistsPerRun() * 5);
            LocalDateTime now = LocalDateTime.now();
            List<Artist> due = artistRepository.findDueForImageCheck(
                    state.wikimediaEnabled, now.minus(properties.foundRecheck()), now.minus(properties.noneRecheck()),
                    state.fanartAvailable, now.minus(fanartProperties.foundRecheck()),
                    now.minus(fanartProperties.noneRecheck()), PageRequest.of(0, properties.maxArtistsPerRun()));
            log.info("아티스트 사진 수집 시작: 새 아티스트 {}명 등록, 확인 대상 {}명", registered, due.size());
            for (Artist artist : due) {
                try {
                    ArtistLookup lookup = lookUp(artist, state);
                    writer.record(artist.getId(), lookup, LocalDateTime.now());
                    checked++;
                    if (lookup.image() != null && lookup.image().found()) {
                        found++;
                    } else if (lookup.image() != null) {
                        none++;
                    }
                    if (lookup.mbid().outcome() == MbidLookup.Outcome.FOUND) {
                        withMusicbrainzId++;
                    }
                    if (lookup.banner() != null && lookup.banner().found()) {
                        banners++;
                    }
                    if (lookup.fanart() != null
                            && (lookup.fanart().thumbUrl() != null || lookup.fanart().backgroundUrl() != null)) {
                        fanart++;
                    }
                } catch (RuntimeException e) {
                    // 위키미디어 호출 제한이나 장애에서는 더 부르지 않고 접음. 못 끝낸 아티스트는 다음 실행에서 이어 감
                    log.warn("아티스트 사진 조회 실패, 이번 실행을 접습니다: {}", e.getClass().getSimpleName());
                    interrupted = true;
                    break;
                }
            }
        } finally {
            running.set(false);
        }
        log.info("아티스트 사진 수집 완료: 확인 {}명, 사진 {}명, 없음 {}명, MBID {}명, 배경 {}명, Fanart.tv {}명", checked,
                found, none, withMusicbrainzId, banners, fanart);
        return new SyncResult(checked, found, none, withMusicbrainzId, banners, fanart, interrupted, null);
    }

    // 정기 배치용. 1차·2차 결과를 합쳐 한 번에 저장
    private ArtistLookup lookUp(Artist artist, RunState state) {
        FirstStage first = lookUpFirst(artist, state);
        if (first.complete()) {
            return first.lookup();
        }
        ArtistLookup head = first.lookup();
        ArtistLookup rest = lookUpRest(artist, first);
        return new ArtistLookup(head.image() != null ? head.image() : rest.image(), rest.banner(), head.mbid(),
                rest.aliases(), head.fanart(), rest.info());
    }

    // 화면에 최종으로 보일 사진만 확정. 사진 우선순위가 Fanart.tv → 위키미디어라 MBID와 Fanart.tv를 먼저 확인하고,
    // Fanart.tv 사진이 없을 때만 위키미디어 프로필 사진 확인. 위키미디어 사진이 먼저 보였다가 바뀌는 깜빡임 방지
    private FirstStage lookUpFirst(Artist artist, RunState state) {
        if (!state.wikimediaEnabled) {
            ArtistLookup fanartOnly = new ArtistLookup(null, null, MbidLookup.unknown(), null,
                    lookUpFanart(artist.getMusicbrainzId(), state), null);
            return new FirstStage(fanartOnly, Optional.empty(), null, null, false, true);
        }
        long itunesArtistId = artist.getItunesArtistId();
        Optional<String> item = wikimediaCaller.call(() -> wikimediaClient.findItemByAppleMusicArtistId(itunesArtistId));
        Optional<WikidataEntity> entity = item.isEmpty()
                ? Optional.empty()
                : wikimediaCaller.call(() -> wikimediaClient.findEntity(item.get()));
        // 위키데이터에 MBID가 없으면 MusicBrainz 확인까지 1차에 포함. 2차로 미루면 위키미디어 사진 뒤 Fanart.tv 사진으로 바뀜
        MbidLookup mbid = artist.getMbidSource() == MbidSource.MANUAL
                ? MbidLookup.unknown()
                : lookUpMusicbrainzId(artist, entity, state);
        String musicbrainzId = musicbrainzIdAfter(artist, mbid);
        FanartLookup fanart = lookUpFanart(musicbrainzId, state);
        boolean fanartShown = fanart != null && fanart.thumbUrl() != null;
        // 위키데이터에 Apple Music ID가 없는 아티스트는 MBID로 한 번 더 찾음.
        // Fanart.tv 사진이 화면에 쓰이면 첫 사진이 늦지 않도록 2차로 미룸
        String mbidToTrace = item.isEmpty() ? musicbrainzId : null;
        if (mbidToTrace != null && !fanartShown) {
            entity = traceEntity(artist, mbidToTrace);
            mbidToTrace = null;
        }
        String wikidataId = entity.map(WikidataEntity::id).orElse(item.orElse(null));
        ImageLookup image = fanartShown ? null : lookUpImage(wikidataId, profileFile(entity));
        return new FirstStage(new ArtistLookup(image, null, mbid, null, fanart, null), entity, wikidataId,
                mbidToTrace, fanartShown, false);
    }

    // MBID로 찾은 위키데이터 항목. 공동 명의의 Apple Music 페이지가 MusicBrainz에서 참여자 한 명에 이어진 경우가 있어
    // (Lainey Wilson & John Mayer → Lainey Wilson), 항목의 이름이나 별칭이 iTunes 이름과 같을 때만 사용
    private Optional<WikidataEntity> traceEntity(Artist artist, String musicbrainzId) {
        Optional<String> item = wikimediaCaller.call(() -> wikimediaClient.findItemByMusicbrainzId(musicbrainzId));
        if (item.isEmpty()) {
            return Optional.empty();
        }
        return wikimediaCaller.call(() -> wikimediaClient.findEntity(item.get()))
                .filter(entity -> hasName(entity, artist.getName()));
    }

    private static boolean hasName(WikidataEntity entity, String itunesName) {
        String name = ArtistNames.normalize(itunesName);
        return !name.isEmpty() && Stream.concat(entity.labels().stream(), entity.aliases().stream())
                .map(ArtistNames::normalize)
                .anyMatch(name::equals);
    }

    private static String profileFile(Optional<WikidataEntity> entity) {
        return entity.map(WikidataEntity::imageFile).orElse(null);
    }

    // 1차에서 정한 MBID·Fanart.tv는 다시 저장하지 않음(MbidLookup.unknown, fanart null로 기존 값 유지)
    private ArtistLookup lookUpRest(Artist artist, FirstStage first) {
        Optional<WikidataEntity> entity = first.mbidToTrace() == null
                ? first.entity()
                : traceEntity(artist, first.mbidToTrace());
        String wikidataId = entity.map(WikidataEntity::id).orElse(first.wikidataId());
        String profileFile = profileFile(entity);
        ImageLookup image = first.profileDeferred() ? lookUpImage(wikidataId, profileFile) : null;
        BannerLookup banner = lookUpBanner(entity, profileFile, artistNames(artist.getName(), entity));
        return new ArtistLookup(image, banner, MbidLookup.unknown(), aliasCandidates(artist.getName(), entity), null,
                lookUpInfo(entity));
    }

    // 장소·멤버·그룹·레이블 이름은 한 번에 묶어 조회하고, 장소가 국가가 아니면 그 국가 이름만 한 번 더 조회.
    // 이름 조회가 실패하면 정보만 이번에 건너뛰고(null) 기존 값 유지. 사진 수집은 계속
    private InfoLookup lookUpInfo(Optional<WikidataEntity> entity) {
        if (entity.isEmpty()) {
            return InfoLookup.none();
        }
        InfoClaims claims = entity.get().info();
        List<String> ids = claims.relatedIds();
        try {
            Map<String, RelatedEntity> related = new LinkedHashMap<>();
            if (!ids.isEmpty()) {
                related.putAll(wikimediaCaller.call(() -> wikimediaClient.findRelatedEntities(ids)));
            }
            Optional<String> country = WikidataInfoParser.originCountryId(claims, related);
            if (country.isPresent()) {
                related.putAll(wikimediaCaller.call(() -> wikimediaClient.findRelatedEntities(List.of(country.get()))));
            }
            return WikidataInfoParser.build(claims, related);
        } catch (RuntimeException e) {
            log.warn("위키데이터 정보 이름 조회 실패, 이번에는 정보를 건너뜁니다: {}", e.getClass().getSimpleName());
            return null;
        }
    }

    private ImageLookup lookUpImage(String wikidataId, String fileName) {
        if (fileName == null) {
            return ImageLookup.none(wikidataId);
        }
        Optional<CommonsFile> file = wikimediaCaller.call(() -> wikimediaClient.findFileLicense(fileName));
        if (file.isEmpty() || !isUsable(file.get())) {
            return ImageLookup.none(wikidataId);
        }
        CommonsFile commons = file.get();
        return new ImageLookup(wikidataId, commons.fileName(), blankToNull(commons.author()),
                commons.licenseName(), blankToNull(commons.licenseUrl()), positiveOrNull(commons.width()),
                positiveOrNull(commons.height()));
    }

    // 공용 분류(P373)의 사진과 페이지 배너(P948)를 후보로 가로 사진 한 장 선별
    private BannerLookup lookUpBanner(Optional<WikidataEntity> entity, String profileFile, List<String> names) {
        String category = entity.map(WikidataEntity::commonsCategory).orElse(null);
        String pageBanner = entity.map(WikidataEntity::pageBanner).orElse(null);
        if (category == null && pageBanner == null) {
            return BannerLookup.none();
        }
        List<CommonsFile> candidates = new ArrayList<>();
        if (category != null) {
            candidates.addAll(wikimediaCaller.call(() -> wikimediaClient.findCategoryImages(category)));
        }
        if (pageBanner != null && candidates.stream().noneMatch(file -> sameFileName(file.fileName(), pageBanner))) {
            wikimediaCaller.call(() -> wikimediaClient.findFileLicense(pageBanner)).ifPresent(candidates::add);
        }
        return ArtistBannerSelector.select(candidates, profileFile, pageBanner, names)
                .map(file -> new BannerLookup(file.fileName(), blankToNull(file.author()), file.licenseName(),
                        blankToNull(file.licenseUrl())))
                .orElseGet(BannerLookup::none);
    }

    // 배경 사진 파일 이름과 맞춰 볼 이름. iTunes 이름과 위키데이터 이름·별칭
    private static List<String> artistNames(String itunesName, Optional<WikidataEntity> entity) {
        List<String> names = new ArrayList<>();
        names.add(itunesName);
        entity.ifPresent(found -> {
            names.addAll(found.labels());
            names.addAll(found.aliases());
        });
        return names;
    }

    // 이번 조회를 반영한 뒤의 MBID. Fanart.tv는 이 값으로 조회
    private static String musicbrainzIdAfter(Artist artist, MbidLookup mbid) {
        return switch (mbid.outcome()) {
            case FOUND -> mbid.musicbrainzId();
            case NONE -> null;
            case NONE_ON_WIKIDATA -> artist.getMbidSource() == MbidSource.WIKIDATA ? null : artist.getMusicbrainzId();
            case UNKNOWN -> artist.getMusicbrainzId();
        };
    }

    // MBID가 없거나 Fanart.tv를 쓸 수 없으면 null로 기존 값 유지
    private FanartLookup lookUpFanart(String musicbrainzId, RunState state) {
        if (musicbrainzId == null || !state.fanartAvailable) {
            return null;
        }
        try {
            ArtistImages images = fanartCaller.call(() -> fanartClient.findArtistImages(musicbrainzId));
            return new FanartLookup(images.thumbUrl(), images.backgroundUrl());
        } catch (RuntimeException e) {
            // Fanart.tv 장애가 위키미디어·MBID 수집까지 막지 않도록 이번 실행에서만 끄고 기존 값 유지
            log.warn("Fanart.tv 조회 실패, 이번 실행의 나머지는 Fanart.tv를 건너뜁니다: {}", e.getClass().getSimpleName());
            state.fanartAvailable = false;
            return null;
        }
    }

    // 값이 정확히 하나일 때만 사용. 둘 이상이면 모호하므로 다음 경로로 확인.
    // 순서: 위키데이터 → Apple Music 링크(새 주소 → 예전 iTunes 주소) → 이름 검색과 음반 제목 대조
    private MbidLookup lookUpMusicbrainzId(Artist artist, Optional<WikidataEntity> entity, RunState state) {
        List<String> fromWikidata = entity.map(WikidataEntity::musicbrainzIds).orElse(List.of());
        if (fromWikidata.size() == 1) {
            return MbidLookup.found(fromWikidata.get(0), MbidSource.WIKIDATA);
        }
        if (!musicBrainzClient.configured()) {
            return MbidLookup.noneOnWikidata();
        }
        if (!state.musicBrainzAvailable) {
            return MbidLookup.unknown();
        }
        try {
            Optional<MbidLookup> linked = lookUpByAppleLink(artist.getItunesArtistId());
            if (linked.isPresent()) {
                return linked.get();
            }
            return searchMusicbrainzId(artist)
                    .map(mbid -> MbidLookup.found(mbid, MbidSource.MUSICBRAINZ_NAME))
                    .orElseGet(MbidLookup::none);
        } catch (RuntimeException e) {
            // MusicBrainz 장애가 사진 수집까지 막지 않도록 이번 실행에서만 끄고 기존 값 유지
            log.warn("MusicBrainz 조회 실패, 이번 실행의 나머지는 위키데이터 값만 사용합니다: {}",
                    e.getClass().getSimpleName());
            state.musicBrainzAvailable = false;
            return MbidLookup.unknown();
        }
    }

    // 한 주소에 아티스트가 둘 이상 이어져 있으면 모호하므로 다른 주소·이름 검색까지 가지 않고 none.
    // 어느 주소에도 링크가 없으면 빈 값
    private Optional<MbidLookup> lookUpByAppleLink(long itunesArtistId) {
        for (String country : MusicBrainzClient.STORE_COUNTRIES) {
            Optional<MbidLookup> decided = decideByLink(musicBrainzCaller.call(
                    () -> musicBrainzClient.findArtistIdsByAppleMusicUrl(country, itunesArtistId)));
            if (decided.isPresent()) {
                return decided;
            }
        }
        for (String country : MusicBrainzClient.STORE_COUNTRIES) {
            Optional<MbidLookup> decided = decideByLink(musicBrainzCaller.call(
                    () -> musicBrainzClient.findArtistIdsByLegacyItunesUrl(country, itunesArtistId)));
            if (decided.isPresent()) {
                return decided;
            }
        }
        return Optional.empty();
    }

    private static Optional<MbidLookup> decideByLink(List<String> ids) {
        if (ids.size() == 1) {
            return Optional.of(MbidLookup.found(ids.get(0), MbidSource.MUSICBRAINZ_URL));
        }
        return ids.isEmpty() ? Optional.empty() : Optional.of(MbidLookup.none());
    }

    // Apple Music 링크가 없는 아티스트. iTunes 이름으로 먼저 찾고, 이름이 같은 후보가 없을 때만 별칭으로 한 번 더 검색.
    // 음반 제목이 겹치는 후보가 딱 하나이고, 그 후보에 다른 Apple Music 아티스트 링크가 없을 때만 채택
    private Optional<String> searchMusicbrainzId(Artist artist) {
        Set<String> titles = MusicbrainzNameMatch.normalizedTitles(
                artistRepository.findKnownAlbumTitles(artist.getItunesArtistId()));
        if (titles.isEmpty()) {
            return Optional.empty();
        }
        List<String> names = searchNames(artist);
        Set<String> normalizedNames = new HashSet<>();
        names.forEach(name -> normalizedNames.add(ArtistNames.normalize(name)));
        Map<String, ArtistCandidate> candidates = new LinkedHashMap<>();
        for (String name : names.stream().limit(MAX_NAME_SEARCHES).toList()) {
            for (ArtistCandidate candidate : musicBrainzCaller.call(() -> musicBrainzClient.searchArtists(name))) {
                if (MusicbrainzNameMatch.sameName(candidate, normalizedNames)) {
                    candidates.putIfAbsent(candidate.id(), candidate);
                }
            }
            if (!candidates.isEmpty()) {
                break;
            }
        }
        // 같은 이름 후보가 너무 많으면 모두 대조하지 못하므로 모호한 것으로 봄
        if (candidates.isEmpty() || candidates.size() > MAX_TITLE_CHECKS) {
            return Optional.empty();
        }
        List<String> matched = new ArrayList<>();
        for (String mbid : candidates.keySet()) {
            List<String> groups = musicBrainzCaller.call(() -> musicBrainzClient.findReleaseGroupTitles(mbid));
            if (MusicbrainzNameMatch.sharesTitle(groups, titles)) {
                matched.add(mbid);
            }
        }
        if (matched.size() != 1) {
            return Optional.empty();
        }
        String mbid = matched.get(0);
        List<Long> linked = musicBrainzCaller.call(() -> musicBrainzClient.findAppleMusicArtistIds(mbid));
        return linked.isEmpty() || linked.contains(artist.getItunesArtistId()) ? Optional.of(mbid) : Optional.empty();
    }

    // iTunes 이름과 저장된 별칭. 정규화한 값이 같은 표기는 하나만
    private List<String> searchNames(Artist artist) {
        Map<String, String> byNormalized = new LinkedHashMap<>();
        byNormalized.putIfAbsent(ArtistNames.normalize(artist.getName()), artist.getName());
        for (ArtistAlias alias : artistAliasRepository.findByArtistId(artist.getId())) {
            byNormalized.putIfAbsent(alias.getNormalized(), alias.getAlias());
        }
        byNormalized.remove("");
        return List.copyOf(byNormalized.values());
    }

    // 출처 우선순위(iTunes 이름 → 위키데이터 이름 → 위키데이터 별칭)는 저장할 때 반영
    private List<AliasCandidate> aliasCandidates(String itunesName, Optional<WikidataEntity> entity) {
        List<AliasCandidate> candidates = new ArrayList<>();
        candidates.add(new AliasCandidate(itunesName, ArtistAliasSource.ITUNES));
        entity.ifPresent(found -> {
            ArtistAliasSource labelSource = labelsAreBirthNames(itunesName, found)
                    ? ArtistAliasSource.WIKIDATA_ALIAS : ArtistAliasSource.WIKIDATA_LABEL;
            found.labels().forEach(label -> candidates.add(new AliasCandidate(label, labelSource)));
            found.aliases().forEach(alias -> candidates.add(new AliasCandidate(alias, ArtistAliasSource.WIKIDATA_ALIAS)));
        });
        return candidates;
    }

    // 활동명이 따로 있는 가수의 대표 이름이 본명이면(진영 → 박진영) 다른 언어 대표 이름도 본명 표기라
    // 동명이인 공연에 붙지 않도록 모두 별칭 등급으로 낮춤. 본명이 곧 활동명인 가수(이무진)는 그대로
    private static boolean labelsAreBirthNames(String itunesName, WikidataEntity entity) {
        String stageName = ArtistNames.normalize(itunesName);
        Set<String> birthNames = new HashSet<>();
        entity.birthNames().forEach(name -> birthNames.add(ArtistNames.normalize(name)));
        return entity.labels().stream()
                .map(ArtistNames::normalize)
                .anyMatch(label -> birthNames.contains(label) && !label.equals(stageName));
    }

    private static boolean isUsable(CommonsFile file) {
        return ImageLicensePolicy.isUsable(file.licenseName(), file.author());
    }

    private static boolean sameFileName(String a, String b) {
        return a.replace('_', ' ').equalsIgnoreCase(b.replace('_', ' '));
    }

    private static String blankToNull(String value) {
        return value == null || value.isBlank() ? null : value;
    }

    private static Integer positiveOrNull(int value) {
        return value > 0 ? value : null;
    }
}
