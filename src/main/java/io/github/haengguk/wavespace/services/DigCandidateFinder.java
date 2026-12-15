package io.github.haengguk.wavespace.services;

import io.github.haengguk.wavespace.config.DigPreferenceProperties;
import io.github.haengguk.wavespace.config.DigSessionProperties;
import io.github.haengguk.wavespace.config.TasteProperties;
import io.github.haengguk.wavespace.dto.DigReasonDto;
import io.github.haengguk.wavespace.dto.DigReasonDto.ArtistRef;
import io.github.haengguk.wavespace.dto.DigReasonDto.LabelRef;
import io.github.haengguk.wavespace.dto.DigReasonDto.ListRef;
import io.github.haengguk.wavespace.dto.DigReasonDto.UserRef;
import io.github.haengguk.wavespace.models.Artist;
import io.github.haengguk.wavespace.models.ArtistImageStatus;
import io.github.haengguk.wavespace.models.DigSeedKind;
import io.github.haengguk.wavespace.models.DigSource;
import io.github.haengguk.wavespace.models.PreferredGenre;
import io.github.haengguk.wavespace.models.RatingScale;
import io.github.haengguk.wavespace.repositories.DigCandidateRepository;
import io.github.haengguk.wavespace.repositories.DigCandidateRepository.ChartRow;
import io.github.haengguk.wavespace.repositories.DigCandidateRepository.DigTrackRow;
import io.github.haengguk.wavespace.repositories.DigCandidateRepository.FriendRatingRow;
import io.github.haengguk.wavespace.repositories.DigCandidateRepository.LabelMateRow;
import io.github.haengguk.wavespace.repositories.DigCandidateRepository.LinkRow;
import io.github.haengguk.wavespace.repositories.DigCandidateRepository.NeighborRatingRow;
import io.github.haengguk.wavespace.repositories.DigCandidateRepository.SavedSeedRow;
import io.github.haengguk.wavespace.repositories.DigCandidateRepository.SeedRow;
import io.github.haengguk.wavespace.repositories.DigCandidateRepository.SongRef;
import io.github.haengguk.wavespace.services.catalog.ArtistDigTrackSyncService;
import io.github.haengguk.wavespace.services.catalog.ArtistNames;
import io.github.haengguk.wavespace.services.catalog.ArtistSimilarSyncService;
import org.springframework.stereotype.Service;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.Collection;
import java.util.Collections;
import java.util.Comparator;
import java.util.HashSet;
import java.util.LinkedHashMap;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Objects;
import java.util.Optional;
import java.util.Random;
import java.util.Set;
import java.util.stream.Collectors;

// 소스별 디깅 후보 목록. 후보 하나가 카드 한 장 자리이고, 아티스트 소스는 고를 곡을 우선순위대로 여러 개 가짐.
// 목록은 (사용자, 날짜, 소스) 시드로 섞어 같은 날 다시 열면 남은 곡 위주로 이어지고 다음 날 새 조합이 됨
@Service
public class DigCandidateFinder {

    // 4.0점 이상(반 단위 정수). 배치가 대표곡을 모으는 시드 기준과 같음
    static final int HIGH_RATING_HALF = ArtistDigTrackSyncService.SEED_MIN_RATING_HALF;
    // 넘긴 곡이 다시 후보가 되기까지의 기간
    static final int SKIP_DAYS = 90;
    private static final int MAX_SEEDS = DigPreferenceProperties.MAX_SEEDS;
    // 이만큼 담으면 여러 곡을 담은 아티스트
    private static final int REPEATED_SAVES = 2;
    private static final int FRIEND_DAYS = 90;
    // 비슷한 아티스트 가운데 먼저 쓰는 순위. 그 뒤는 유사도가 낮아 모자랄 때만
    private static final int NEAR_LINKS = ArtistSimilarSyncService.LINKED_TARGET;
    // 대표곡 수집 순위 1~2위는 대표곡, 3~10위는 수록곡
    private static final int FEATURED_LAST_POSITION = 2;
    private static final int FRIEND_ROWS = 300;
    private static final int LIST_ROWS = 200;
    private static final int CHART_ROWS = 300;
    private static final int SHOWN_FRIENDS = 2;
    // 취향 이웃 한 명당 읽을 곡 수. 이웃 10명이면 최대 300곡
    private static final int NEIGHBOR_ROWS = 30;
    // 아티스트 시드 대체 출처의 후보 상한. 한 세션이 최대 20장이라 넉넉한 여유
    private static final int LABEL_MATES = 20;
    private static final int FAN_ROWS = 200;
    private static final int GENRE_ROWS = 200;
    // 장르별 인기곡 목록이 장르당 최대 100곡
    private static final int GENRE_TOP_ROWS = 100;

    public record Candidate(DigSource source, List<SongRef> songs, DigReasonDto reason) {
    }

    public record Seed(Long artistId, Long itunesArtistId, String name, DigSeedKind kind, BigDecimal rating) {

        ArtistRef ref() {
            return new ArtistRef(name, itunesArtistId);
        }
    }

    // 용도별 시드. forSimilar는 비슷한 아티스트의 곡, forKnown은 시드 자신의 다른 곡을 찾을 때
    public record SeedSet(List<Seed> forSimilar, List<Seed> forKnown) {
    }

    // pending이면 이어진 아티스트 가운데 대표곡을 아직 모으지 않은 아티스트가 있음.
    // pendingNeighborIds는 그 가운데 시드의 수집 사슬이 모으지 않는 대체 출처 아티스트(artists.id)
    public record SeedArtistCandidates(List<Candidate> candidates, boolean pending, List<Long> pendingNeighborIds) {
    }

    // 요청 한 번의 기준 시각과 결정론적 섞기. 섞기 기준 날짜는 세션이면 오늘, 주간 디깅이면 그 주 월요일
    public record DigContext(Long userId, LocalDateTime now, LocalDate shuffleDay) {

        public DigContext(Long userId, LocalDateTime now) {
            this(userId, now, now.toLocalDate());
        }

        LocalDateTime skipSince() {
            return now.minusDays(SKIP_DAYS);
        }

        Random random(Object... parts) {
            return new Random(Objects.hash(userId, shuffleDay, List.of(parts)));
        }
    }

    private final DigCandidateRepository repository;
    private final TasteProperties tasteProperties;
    private final DigPreferenceProperties preferences;
    private final DigSessionProperties properties;

    public DigCandidateFinder(DigCandidateRepository repository, TasteProperties tasteProperties,
            DigPreferenceProperties preferences, DigSessionProperties properties) {
        this.repository = repository;
        this.tasteProperties = tasteProperties;
        this.preferences = preferences;
        this.properties = properties;
    }

    // 평가 쪽(평가·최애·나중에 듣기)과 디깅에서 담은 쪽이 자리를 나눠 씀.
    // 담은 쪽은 용도마다 아직 낼 곡이 있는 아티스트만 골라, 곡을 모으지 않았거나 다 판단한 아티스트의 자리는 다음 아티스트에게 넘김
    public SeedSet seeds(DigContext context) {
        boolean sharedSlots = preferences.savedSeeds() == 0;
        List<Seed> rated = repository.findSeeds(context.userId(), HIGH_RATING_HALF, sharedSlots, MAX_SEEDS).stream()
                .map(DigCandidateFinder::seed)
                .toList();
        if (sharedSlots) {
            return new SeedSet(rated, rated);
        }
        List<SavedSeedRow> saved = repository.findSavedSeeds(context.userId(),
                context.now().minusDays(preferences.savedRepeatDays()), context.skipSince(),
                properties.similarLinkLimit());
        return new SeedSet(
                pickSeeds(rated, saved.stream().filter(SavedSeedRow::hasSimilarTracks).toList()),
                pickSeeds(rated, saved.stream().filter(SavedSeedRow::hasOwnTracks).toList()));
    }

    // 평가 쪽 몫 → 담은 쪽 몫(최근 담은 순, 여러 곡을 담은 순) → 남는 자리는 평가 쪽 나머지, 담은 쪽 나머지 순.
    // 양쪽과 비슷한 아티스트는 앞선 시드가 근거가 되므로, 고른 순서와 관계없이 평가 쪽을 앞에 둠
    private List<Seed> pickSeeds(List<Seed> rated, List<SavedSeedRow> savedRows) {
        int savedSlots = preferences.savedSeeds();
        List<Seed> recent = savedRows.stream().map(DigCandidateFinder::savedSeed).toList();
        List<Seed> repeated = savedRows.stream()
                .filter(row -> row.recentSongs() >= REPEATED_SAVES)
                .sorted(Comparator.comparingInt(SavedSeedRow::recentSongs).reversed())
                .map(DigCandidateFinder::savedSeed)
                .toList();

        Set<Long> used = new HashSet<>();
        List<Seed> ratedSeeds = new ArrayList<>();
        List<Seed> savedSeeds = new ArrayList<>();
        fillUpTo(ratedSeeds, MAX_SEEDS - savedSlots, rated, used);
        fillUpTo(savedSeeds, Math.min(preferences.savedRecentSeeds(), savedSlots), recent, used);
        fillUpTo(savedSeeds, savedSlots, repeated, used);
        fillUpTo(savedSeeds, savedSlots, recent, used);
        fillUpTo(ratedSeeds, MAX_SEEDS - savedSeeds.size(), rated, used);
        fillUpTo(savedSeeds, MAX_SEEDS - ratedSeeds.size(), recent, used);

        List<Seed> picked = new ArrayList<>(ratedSeeds);
        picked.addAll(savedSeeds);
        return picked;
    }

    // 이미 고른 아티스트는 건너뛰고 size명이 될 때까지 앞에서부터
    private static void fillUpTo(List<Seed> target, int size, List<Seed> candidates, Set<Long> used) {
        for (Seed candidate : candidates) {
            if (target.size() >= size) {
                return;
            }
            if (used.add(candidate.artistId())) {
                target.add(candidate);
            }
        }
    }

    // 판본만 다른 같은 곡까지 거르는 데 쓰는 이미 판단한 곡의 키. 이번 주 주간 디깅 묶음의 곡도 함께 막아
    // 같은 주에 세션에서 먼저 나오지 않게 함(묶음에서 판단한 곡은 원래 빠지므로 남은 곡만 새로 막히는 셈)
    public Set<String> judgedKeys(DigContext context) {
        Set<String> keys = repository.findJudgedSongs(context.userId(), context.skipSince()).stream()
                .map(DigCandidateFinder::editionKey)
                .collect(Collectors.toCollection(HashSet::new));
        LocalDate weekStart = WeeklyDigService.weekStartOf(context.now().toLocalDate());
        keys.addAll(weeklyDigKeys(context.userId(), weekStart, weekStart.plusWeeks(1)));
        return keys;
    }

    // 지난 주간 디깅 묶음(week_start가 since 이상 until 미만)에 있던 곡의 키. 판단 여부와 관계없이 판본까지 거름
    public Set<String> weeklyDigKeys(Long userId, LocalDate since, LocalDate until) {
        return repository.findWeeklyDigSongs(userId, since, until).stream()
                .map(DigCandidateFinder::editionKey)
                .collect(Collectors.toSet());
    }

    // 거듭 넘겨 잠시 쉬는 아티스트(iTunes ID). 횟수나 쉬는 기간이 0이면 아무도 쉬지 않음
    public Set<Long> restingArtistIds(DigContext context) {
        if (preferences.skipRestCount() == 0 || preferences.restDays() == 0) {
            return Set.of();
        }
        return repository.findRestingItunesArtistIds(context.userId(), HIGH_RATING_HALF, preferences.skipRestCount(),
                context.now().minusDays(preferences.skipWindowDays()),
                context.now().minusDays(preferences.restDays()));
    }

    // 시드와 연결된 비슷한 아티스트 가운데 내가 모르는 아티스트. 가까운 순위끼리 섞어 앞에, 먼 순위끼리 섞어 뒤에 둠.
    // 여러 시드에 걸치면 가까운 순위로 이어진 시드를, 그런 시드가 여럿이면 앞선 시드를 근거로 씀
    public List<Candidate> similarArtists(DigContext context, List<Seed> seeds, double featuredRatio) {
        if (seeds.isEmpty()) {
            return List.of();
        }
        Set<Long> known = repository.findKnownItunesArtistIds(context.userId());
        Map<Long, Seed> seedById = new LinkedHashMap<>();
        seeds.forEach(seed -> seedById.put(seed.artistId(), seed));
        Map<Long, List<LinkRow>> linksBySeed = repository
                .findLinks(seedById.keySet(), properties.similarLinkLimit()).stream()
                .collect(Collectors.groupingBy(LinkRow::seedArtistId, LinkedHashMap::new, Collectors.toList()));
        Map<Long, Seed> near = new LinkedHashMap<>();
        Map<Long, Seed> far = new LinkedHashMap<>();
        for (Seed seed : seeds) {
            for (LinkRow link : linksBySeed.getOrDefault(seed.artistId(), List.of())) {
                if (!seedById.containsKey(link.artistId()) && !known.contains(link.itunesArtistId())) {
                    (link.rank() <= NEAR_LINKS ? near : far).putIfAbsent(link.artistId(), seed);
                }
            }
        }
        near.keySet().forEach(far::remove);

        Set<Long> artistIds = new HashSet<>(near.keySet());
        artistIds.addAll(far.keySet());
        Map<Long, List<SongRef>> songs = digTracks(context, artistIds, featuredRatio);
        List<Candidate> candidates = new ArrayList<>(shuffled(similarTo(near, songs), context,
                DigSource.SIMILAR_ARTIST));
        candidates.addAll(shuffled(similarTo(far, songs), context, "similar-far"));
        return candidates;
    }

    private static List<Candidate> similarTo(Map<Long, Seed> seedOf, Map<Long, List<SongRef>> songs) {
        return songs.entrySet().stream()
                .filter(entry -> seedOf.containsKey(entry.getKey()))
                .map(entry -> {
                    Seed seed = seedOf.get(entry.getKey());
                    return new Candidate(DigSource.SIMILAR_ARTIST, entry.getValue(),
                            DigReasonDto.ofSeed(seed.ref(), seed.kind(), seed.rating()));
                })
                .toList();
    }

    // 시드 아티스트 자신의 아직 판단하지 않은 곡. 근거의 아티스트는 곡의 아티스트 자신
    public List<Candidate> knownArtists(DigContext context, List<Seed> seeds, double featuredRatio) {
        Map<Long, Seed> seedById = new LinkedHashMap<>();
        seeds.forEach(seed -> seedById.put(seed.artistId(), seed));
        List<Candidate> candidates = fromDigTracks(context, seedById.keySet(), featuredRatio, DigSource.KNOWN_ARTIST,
                artistId -> {
                    Seed seed = seedById.get(artistId);
                    return DigReasonDto.ofSeed(seed.ref(), seed.kind(), seed.rating());
                });
        return shuffled(candidates, context, DigSource.KNOWN_ARTIST);
    }

    // 아티스트 화면에서 고른 시드와 비슷한 아티스트의 곡. 시드 자신은 제외.
    // 시드의 비슷한 아티스트 목록을 먼저 쓰고, 다른 아티스트가 시드를 비슷한 아티스트로 둔 역방향 연결이 뒤를 채움
    public SeedArtistCandidates seedArtist(DigContext context, Artist seed, double featuredRatio) {
        List<LinkRow> links = repository.findLinks(List.of(seed.getId()), ArtistSimilarSyncService.LINKED_TARGET);
        Set<Long> artistIds = links.stream().map(LinkRow::artistId).collect(Collectors.toCollection(HashSet::new));
        List<LinkRow> reverse = repository
                .findReverseLinks(seed.getId(), seed.getMusicbrainzId(), ArtistSimilarSyncService.LINKED_TARGET)
                .stream()
                .filter(link -> !artistIds.contains(link.artistId()))
                .toList();
        ArtistRef ref = ref(seed);
        ReasonOf reason = artistId -> DigReasonDto.ofSeed(ref, DigSeedKind.SEED, null);
        List<Candidate> candidates = new ArrayList<>(shuffled(
                fromDigTracks(context, artistIds, featuredRatio, DigSource.SIMILAR_ARTIST, reason),
                context, DigSource.SIMILAR_ARTIST));
        candidates.addAll(shuffled(fromDigTracks(context, reverse.stream().map(LinkRow::artistId).toList(),
                featuredRatio, DigSource.SIMILAR_ARTIST, reason), context, "reverse"));
        boolean pending = links.stream().anyMatch(link -> isPending(link.digStatus()))
                || reverse.stream().anyMatch(link -> isPending(link.digStatus()));
        List<Long> pendingNeighbors = reverse.stream()
                .filter(link -> isPending(link.digStatus()))
                .map(LinkRow::artistId)
                .toList();
        return new SeedArtistCandidates(candidates, pending, pendingNeighbors);
    }

    // 시드와 같은 레이블·인디 유통사 아티스트의 곡. 비슷한 아티스트가 모자랄 때의 대체 출처
    public SeedArtistCandidates seedLabelMates(DigContext context, Artist seed, double featuredRatio,
            Collection<String> distributors, Collection<String> largeDistributors) {
        List<LabelMateRow> mates = repository.findLabelMates(seed.getId(), normalizedLabels(distributors),
                normalizedLabels(largeDistributors),
                context.userId() + ":" + context.shuffleDay(), LABEL_MATES);
        ArtistRef ref = ref(seed);
        Map<Long, LabelMateRow> byArtist = new LinkedHashMap<>();
        mates.forEach(mate -> byArtist.putIfAbsent(mate.artistId(), mate));
        List<Candidate> candidates = fromDigTracks(context, byArtist.keySet(), featuredRatio, DigSource.LABEL_MATE,
                artistId -> {
                    LabelMateRow mate = byArtist.get(artistId);
                    return DigReasonDto.ofSeedLabel(ref, DigSeedKind.SEED, null,
                            new LabelRef(mate.labelName(), mate.kind()));
                });
        List<Long> pendingNeighbors = mates.stream()
                .filter(mate -> isPending(mate.digStatus()))
                .map(LabelMateRow::artistId)
                .toList();
        return new SeedArtistCandidates(shuffled(candidates, context, DigSource.LABEL_MATE),
                !pendingNeighbors.isEmpty(), pendingNeighbors);
    }

    // 레이블·한국 장르·한글 표기로 본 국내 아티스트 여부
    public boolean isDomestic(Artist seed, Collection<String> domesticLabels) {
        return !repository.findDomesticItunesArtistIds(List.of(seed.getItunesArtistId()),
                normalizedLabels(domesticLabels)).isEmpty();
    }

    // 아티스트 후보(비슷한 아티스트·같은 레이블) 가운데 국내 아티스트의 것만. 후보의 곡은 모두 같은 아티스트
    public List<Candidate> domesticArtists(List<Candidate> candidates, Collection<String> domesticLabels) {
        Set<Long> itunesArtistIds = candidates.stream()
                .map(DigCandidateFinder::artistOf)
                .filter(Objects::nonNull)
                .collect(Collectors.toSet());
        Set<Long> domestic = repository.findDomesticItunesArtistIds(itunesArtistIds,
                normalizedLabels(domesticLabels));
        return candidates.stream()
                .filter(candidate -> {
                    Long itunesArtistId = artistOf(candidate);
                    return itunesArtistId != null && domestic.contains(itunesArtistId);
                })
                .toList();
    }

    private static Long artistOf(Candidate candidate) {
        return candidate.songs().isEmpty() ? null : candidate.songs().get(0).itunesArtistId();
    }

    // 시드 곡을 높게 평가한 다른 사람들이 높게 평가한 곡. 그런 사람이 많은 곡부터 그대로.
    // domesticLabels가 있으면 국내 곡만
    public List<Candidate> seedFans(DigContext context, Artist seed, Collection<String> domesticLabels) {
        ArtistRef ref = ref(seed);
        return repository.findFanRatings(context.userId(), seed.getItunesArtistId(), HIGH_RATING_HALF,
                        domesticLabels == null ? null : normalizedLabels(domesticLabels), context.skipSince(),
                        FAN_ROWS).stream()
                .map(row -> new Candidate(DigSource.FAN_RATING, List.of(row.song()),
                        DigReasonDto.ofSeedFans(ref, row.fans())))
                .toList();
    }

    // 시드 곡에 가장 많이 붙은 장르와 같은 장르의 다른 아티스트 곡. 마지막 대체 출처
    public List<Candidate> seedGenre(DigContext context, Artist seed) {
        List<String> genres = repository.findGenres(seed.getItunesArtistId());
        if (genres.isEmpty()) {
            return List.of();
        }
        String genre = genres.get(0);
        DigReasonDto reason = DigReasonDto.ofSeedGenre(ref(seed), DigSeedKind.SEED, null, genreLabel(genre));
        List<Candidate> candidates = repository.findGenreSongs(context.userId(), genreNames(genre),
                        seed.getItunesArtistId(), null, context.skipSince(), GENRE_ROWS).stream()
                .map(row -> new Candidate(DigSource.GENRE_CATALOG, List.of(row.song()), reason))
                .collect(Collectors.toCollection(ArrayList::new));
        return shuffled(candidates, context, DigSource.GENRE_CATALOG);
    }

    // 국내 시드 몫. 시드 곡에 붙은 장르 전부(예: 록·Korean Indie)와 같은 장르의 국내 곡. 근거에는 곡 자신의 장르
    public List<Candidate> seedDomesticGenre(DigContext context, Artist seed, Collection<String> domesticLabels) {
        Set<String> names = new LinkedHashSet<>();
        repository.findGenres(seed.getItunesArtistId()).forEach(genre -> names.addAll(genreNames(genre)));
        ArtistRef ref = ref(seed);
        List<Candidate> candidates = repository.findGenreSongs(context.userId(), names, seed.getItunesArtistId(),
                        normalizedLabels(domesticLabels), context.skipSince(), GENRE_ROWS).stream()
                .map(row -> new Candidate(DigSource.GENRE_CATALOG, List.of(row.song()),
                        DigReasonDto.ofSeedGenre(ref, DigSeedKind.SEED, null, genreLabel(row.genre()))))
                .collect(Collectors.toCollection(ArrayList::new));
        return shuffled(candidates, context, "domestic-genre");
    }

    // 선호 장르로 묶이는 iTunes 장르는 그 묶음 전체(예: KR 스토어의 "록"과 기본 스토어의 "Rock")로 찾고 우리 장르 이름으로 표시.
    // 묶음 밖 장르(예: Korean Rock)는 그 표기 하나로만
    private static Optional<PreferredGenre> genreGroup(String itunesGenre) {
        String lower = itunesGenre.toLowerCase(Locale.ROOT);
        return Arrays.stream(PreferredGenre.values())
                .filter(genre -> CatalogFilters.itunesGenreNames(genre).contains(lower))
                .findFirst();
    }

    static List<String> genreNames(String itunesGenre) {
        return genreGroup(itunesGenre).map(CatalogFilters::itunesGenreNames)
                .orElseGet(() -> List.of(itunesGenre.toLowerCase(Locale.ROOT)));
    }

    private static String genreLabel(String itunesGenre) {
        return genreGroup(itunesGenre).map(PreferredGenre::getLabel).orElse(itunesGenre);
    }

    // 레이블 표에는 정규화 이름으로 저장돼 설정 값도 같은 규칙으로
    private static Set<String> normalizedLabels(Collection<String> names) {
        return names.stream().map(ArtistNames::normalize)
                .filter(name -> !name.isEmpty())
                .collect(Collectors.toSet());
    }

    private static ArtistRef ref(Artist seed) {
        return new ArtistRef(seed.getName(), seed.getItunesArtistId());
    }

    private static boolean isPending(String digStatus) {
        return ArtistImageStatus.PENDING.name().equals(digStatus);
    }

    // 팔로우한 사람이 최근 90일 안에 높게 평가한 곡. 근거에는 최근에 평가한 사람부터 두 명과 전체 인원
    public List<Candidate> friendRatings(DigContext context) {
        return shuffled(friendRatings(context, FRIEND_DAYS), context, DigSource.FRIEND_RATING);
    }

    // 팔로우한 사람이 최근 days일 안에 높게 평가한 곡을 섞지 않고 가장 최근 평가 순으로. 주간 디깅의 이번 주 친구 평가
    public List<Candidate> recentFriendRatings(DigContext context, int days) {
        return friendRatings(context, days);
    }

    // 곡마다 묶어도 쿼리의 최근 평가 순서 유지
    private List<Candidate> friendRatings(DigContext context, int days) {
        List<FriendRatingRow> rows = repository.findFriendRatings(context.userId(), HIGH_RATING_HALF,
                context.now().minusDays(days), context.skipSince(), FRIEND_ROWS);
        Map<Long, List<FriendRatingRow>> bySong = rows.stream()
                .collect(Collectors.groupingBy(row -> row.song().songId(), LinkedHashMap::new, Collectors.toList()));
        List<Candidate> candidates = new ArrayList<>();
        for (List<FriendRatingRow> ratings : bySong.values()) {
            Map<Long, UserRef> users = new LinkedHashMap<>();
            ratings.forEach(row -> users.putIfAbsent(row.userId(),
                    new UserRef(row.userId(), row.username(), RatingScale.fromHalf(row.ratingHalf()))));
            List<UserRef> shown = users.values().stream().limit(SHOWN_FRIENDS).toList();
            candidates.add(new Candidate(DigSource.FRIEND_RATING, List.of(ratings.get(0).song()),
                    DigReasonDto.ofUsers(shown, users.size())));
        }
        return candidates;
    }

    // 팔로우하지 않은 취향 이웃이 아주 높게 평가한 곡. 근거에는 그 곡을 평가한 이웃 가운데 가장 가까운 한 명과 전체 인원
    public List<Candidate> tasteNeighbors(DigContext context) {
        List<NeighborRatingRow> rows = repository.findNeighborRatings(context.userId(),
                tasteProperties.digMinPercent(), tasteProperties.digNeighbors(),
                RatingScale.toHalf(tasteProperties.digMinRating()), context.skipSince(), NEIGHBOR_ROWS);
        Map<Long, List<NeighborRatingRow>> bySong = rows.stream()
                .collect(Collectors.groupingBy(row -> row.song().songId(), LinkedHashMap::new, Collectors.toList()));
        List<Candidate> candidates = new ArrayList<>();
        for (List<NeighborRatingRow> ratings : bySong.values()) {
            NeighborRatingRow closest = ratings.get(0);
            UserRef user = new UserRef(closest.userId(), closest.username(),
                    RatingScale.fromHalf(closest.ratingHalf()), closest.matchPercent());
            candidates.add(new Candidate(DigSource.TASTE_NEIGHBOR, List.of(closest.song()),
                    DigReasonDto.ofUsers(List.of(user), ratings.size())));
        }
        return shuffled(candidates, context, DigSource.TASTE_NEIGHBOR);
    }

    public List<Candidate> listNeighbors(DigContext context) {
        List<Candidate> candidates = repository
                .findListNeighbors(context.userId(), HIGH_RATING_HALF, context.skipSince(), LIST_ROWS).stream()
                .map(row -> new Candidate(DigSource.LIST_NEIGHBOR, List.of(row.song()),
                        DigReasonDto.ofList(new ListRef(row.listId(), row.listTitle()))))
                .collect(Collectors.toCollection(ArrayList::new));
        return shuffled(candidates, context, DigSource.LIST_NEIGHBOR);
    }

    public List<PreferredGenre> preferredGenres(DigContext context) {
        return repository.findPreferredGenres(context.userId()).stream()
                .map(PreferredGenre::findByCode)
                .flatMap(Optional::stream)
                .toList();
    }

    public Set<Long> knownArtistIds(DigContext context) {
        return repository.findKnownItunesArtistIds(context.userId());
    }

    // 내 선호 장르에 속하는 차트 곡. 근거에는 곡이 속한 선호 장르 이름. 차트에 없는 곡은 이 소스로 내지 않음
    public List<Candidate> preferredGenreCharts(DigContext context) {
        return genreCharts(context, preferredGenres(context));
    }

    // 주어진 장르에 속하는 차트 곡. 근거에는 곡이 속한 장르 이름
    public List<Candidate> genreCharts(DigContext context, Collection<PreferredGenre> genres) {
        Map<String, String> labelByGenre = labelsByItunesGenre(genres);
        if (labelByGenre.isEmpty()) {
            return List.of();
        }
        List<Candidate> candidates = new ArrayList<>();
        for (ChartRow row : repository.findChartSongs(context.userId(), labelByGenre.keySet(), context.skipSince(),
                CHART_ROWS)) {
            String label = row.genre() == null ? null : labelByGenre.get(row.genre().toLowerCase(Locale.ROOT));
            if (label != null) {
                candidates.add(new Candidate(DigSource.GENRE_CHART, List.of(row.song()),
                        DigReasonDto.ofGenre(label)));
            }
        }
        return shuffled(candidates, context, DigSource.GENRE_CHART);
    }

    // 장르별 인기곡 목록(미국 스토어 장르 피드)의 곡. 근거에는 목록의 장르 이름
    public List<Candidate> genreTop(DigContext context, Collection<PreferredGenre> genres) {
        List<Candidate> candidates = repository.findGenreTopSongs(context.userId(),
                        genres.stream().map(PreferredGenre::name).toList(), context.skipSince(),
                        GENRE_TOP_ROWS * Math.max(1, genres.size())).stream()
                .map(row -> new Candidate(DigSource.GENRE_TOP, List.of(row.song()),
                        DigReasonDto.ofGenre(PreferredGenre.findByCode(row.genre())
                                .map(PreferredGenre::getLabel).orElse(row.genre()))))
                .collect(Collectors.toCollection(ArrayList::new));
        return shuffled(candidates, context, DigSource.GENRE_TOP);
    }

    // 직접 고르기의 마지막 보충. DB에 저장된 그 장르 곡 가운데 평가가 많고 높은 곡. 근거에는 곡이 속한 장르 이름
    public List<Candidate> genreCatalog(DigContext context, Collection<PreferredGenre> genres) {
        Map<String, String> labelByGenre = labelsByItunesGenre(genres);
        List<Candidate> candidates = repository.findGenreSongs(context.userId(), labelByGenre.keySet(), null, null,
                        context.skipSince(), GENRE_ROWS).stream()
                .map(row -> new Candidate(DigSource.GENRE_CATALOG, List.of(row.song()),
                        DigReasonDto.ofGenre(labelByGenre.get(row.genre().toLowerCase(Locale.ROOT)))))
                .collect(Collectors.toCollection(ArrayList::new));
        return shuffled(candidates, context, DigSource.GENRE_CATALOG);
    }

    // 직접 고르기 거르기. lowerGenres가 있으면 그 장르(소문자 iTunes 장르명) 곡만, excludedItunesArtistIds의 아티스트 곡은 뺌.
    // 후보의 곡이 모두 빠지면 후보도 빠짐
    public List<Candidate> restrict(List<Candidate> candidates, Set<String> lowerGenres,
            Set<Long> excludedItunesArtistIds) {
        Map<Long, String> genres = lowerGenres == null ? Map.of() : repository.findSongGenres(candidates.stream()
                .flatMap(candidate -> candidate.songs().stream())
                .map(SongRef::songId)
                .collect(Collectors.toSet()));
        List<Candidate> kept = new ArrayList<>();
        for (Candidate candidate : candidates) {
            List<SongRef> songs = candidate.songs().stream()
                    .filter(song -> song.itunesArtistId() == null
                            || !excludedItunesArtistIds.contains(song.itunesArtistId()))
                    .filter(song -> {
                        if (lowerGenres == null) {
                            return true;
                        }
                        String genre = genres.get(song.songId());
                        return genre != null && lowerGenres.contains(genre.toLowerCase(Locale.ROOT));
                    })
                    .toList();
            if (!songs.isEmpty()) {
                kept.add(new Candidate(candidate.source(), songs, candidate.reason()));
            }
        }
        return kept;
    }

    // 소문자 iTunes 장르명 → 우리 장르 이름. 여러 장르에 걸친 표기는 앞선 장르로
    private static Map<String, String> labelsByItunesGenre(Collection<PreferredGenre> genres) {
        Map<String, String> labelByGenre = new LinkedHashMap<>();
        genres.forEach(genre -> CatalogFilters.itunesGenreNames(genre)
                .forEach(name -> labelByGenre.putIfAbsent(name, genre.getLabel())));
        return labelByGenre;
    }

    // 장르와 무관한 차트 곡. 마지막 폴백
    public List<Candidate> charts(DigContext context) {
        List<Candidate> candidates = repository
                .findChartSongs(context.userId(), List.of(), context.skipSince(), CHART_ROWS).stream()
                .map(row -> new Candidate(DigSource.CHART, List.of(row.song()), DigReasonDto.ofGenre(null)))
                .collect(Collectors.toCollection(ArrayList::new));
        return shuffled(candidates, context, DigSource.CHART);
    }

    static String editionKey(SongRef song) {
        return SongDuplicates.keyOf(song.title(), song.artist(), song.songId());
    }

    private interface ReasonOf {
        DigReasonDto reason(Long artistId);
    }

    private List<Candidate> fromDigTracks(DigContext context, Collection<Long> artistIds, double featuredRatio,
            DigSource source, ReasonOf reasonOf) {
        List<Candidate> candidates = new ArrayList<>();
        digTracks(context, artistIds, featuredRatio).forEach((artistId, songs) ->
                candidates.add(new Candidate(source, songs, reasonOf.reason(artistId))));
        return candidates;
    }

    // 한 세션에 같은 아티스트는 한 곡이라 아티스트마다 후보 하나. 대표곡과 수록곡 중 어느 쪽을 먼저 볼지는 비율로 정하고,
    // 그쪽에 남은 곡이 없으면 다른 쪽 곡이 이어서 나옴
    private Map<Long, List<SongRef>> digTracks(DigContext context, Collection<Long> artistIds, double featuredRatio) {
        Map<Long, List<DigTrackRow>> byArtist = repository
                .findDigTracks(artistIds, context.userId(), context.skipSince()).stream()
                .collect(Collectors.groupingBy(DigTrackRow::artistId, LinkedHashMap::new, Collectors.toList()));
        Map<Long, List<SongRef>> songs = new LinkedHashMap<>();
        byArtist.forEach((artistId, tracks) -> {
            Random random = context.random("artist", artistId);
            List<SongRef> featured = new ArrayList<>();
            List<SongRef> rest = new ArrayList<>();
            tracks.forEach(track -> (track.position() <= FEATURED_LAST_POSITION ? featured : rest).add(track.song()));
            boolean featuredFirst = random.nextDouble() < featuredRatio;
            Collections.shuffle(featured, random);
            Collections.shuffle(rest, random);
            List<SongRef> ordered = new ArrayList<>(featuredFirst ? featured : rest);
            ordered.addAll(featuredFirst ? rest : featured);
            songs.put(artistId, ordered);
        });
        return songs;
    }

    private static List<Candidate> shuffled(List<Candidate> candidates, DigContext context, DigSource source) {
        return shuffled(candidates, context, source.name());
    }

    private static List<Candidate> shuffled(List<Candidate> candidates, DigContext context, String key) {
        List<Candidate> copy = new ArrayList<>(candidates);
        Collections.shuffle(copy, context.random(key));
        return copy;
    }

    private static Seed seed(SeedRow row) {
        BigDecimal rating = row.ratingHalf() == null ? null : RatingScale.fromHalf(row.ratingHalf());
        return new Seed(row.artistId(), row.itunesArtistId(), row.name(), DigSeedKind.valueOf(row.kind()), rating);
    }

    private static Seed savedSeed(SavedSeedRow row) {
        return new Seed(row.artistId(), row.itunesArtistId(), row.name(), DigSeedKind.DIG_SAVE, null);
    }
}
