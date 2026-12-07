package io.github.haengguk.wavespace.services.catalog;

import io.github.haengguk.wavespace.models.Artist;
import io.github.haengguk.wavespace.models.ArtistAlias;
import io.github.haengguk.wavespace.models.ArtistAliasSource;
import io.github.haengguk.wavespace.models.ArtistInfoKind;
import io.github.haengguk.wavespace.models.ArtistRelation;
import io.github.haengguk.wavespace.models.ArtistRelationType;
import io.github.haengguk.wavespace.models.DatePrecision;
import io.github.haengguk.wavespace.models.MbidSource;
import io.github.haengguk.wavespace.repositories.ArtistAliasRepository;
import io.github.haengguk.wavespace.repositories.ArtistRelationRepository;
import io.github.haengguk.wavespace.repositories.ArtistRepository;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.LocalDate;
import java.time.LocalDateTime;
import java.util.Comparator;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

// 외부 조회가 끝난 뒤 아티스트의 사진·MBID·별칭·위키데이터 정보를 짧은 트랜잭션으로 반영
@Service
public class ArtistImageWriter {

    // 위키데이터 별칭이 많은 아티스트도 매칭 비용이 커지지 않도록 상한
    static final int MAX_ALIASES = 30;

    // 조회로 알아낸 사진 정보. FOUND이면 파일과 크레딧 값이 모두 있다. 크기를 모르면 null
    public record ImageLookup(String wikidataId, String file, String author, String licenseName, String licenseUrl,
            Integer width, Integer height) {
        public boolean found() {
            return file != null;
        }

        public static ImageLookup none(String wikidataId) {
            return new ImageLookup(wikidataId, null, null, null, null, null, null);
        }
    }

    // 위키미디어 공용 분류에서 고른 배경 사진. 고를 사진이 없으면 file이 null
    public record BannerLookup(String file, String author, String licenseName, String licenseUrl) {
        public boolean found() {
            return file != null;
        }

        public static BannerLookup none() {
            return new BannerLookup(null, null, null, null);
        }
    }

    // Fanart.tv 조회 결과. 둘 다 null이면 등록된 이미지 없음
    public record FanartLookup(String thumbUrl, String backgroundUrl) {
    }

    // MBID 조회 결과. 확인하지 못한 경우와 없다고 확인한 경우를 구분
    public record MbidLookup(Outcome outcome, String musicbrainzId, MbidSource source) {

        public enum Outcome {
            FOUND,
            // 위키데이터와 MusicBrainz 모두 없거나 모호함
            NONE,
            // MusicBrainz를 설정하지 않아 위키데이터만 확인
            NONE_ON_WIKIDATA,
            // MusicBrainz 호출 실패 또는 수동 지정. 기존 값 유지
            UNKNOWN
        }

        public static MbidLookup found(String musicbrainzId, MbidSource source) {
            return new MbidLookup(Outcome.FOUND, musicbrainzId, source);
        }

        public static MbidLookup none() {
            return new MbidLookup(Outcome.NONE, null, null);
        }

        public static MbidLookup noneOnWikidata() {
            return new MbidLookup(Outcome.NONE_ON_WIKIDATA, null, null);
        }

        public static MbidLookup unknown() {
            return new MbidLookup(Outcome.UNKNOWN, null, null);
        }
    }

    public record AliasCandidate(String alias, ArtistAliasSource source) {
    }

    // 멤버·소속 그룹·레이블 한 줄. position은 종류 안에서 1부터
    public record RelationLookup(ArtistRelationType relation, int position, String name, String wikidataId,
            Long itunesArtistId) {
    }

    // 위키데이터 정보 카드. found가 false면 위키데이터 항목이 없어 모두 비움
    public record InfoLookup(boolean found, ArtistInfoKind kind, LocalDate beginDate, DatePrecision beginPrecision,
            String origin, String website, String instagram, String youtubeChannelId, String xHandle,
            List<RelationLookup> relations) {

        public static InfoLookup found(ArtistInfoKind kind, LocalDate beginDate, DatePrecision beginPrecision,
                String origin, String website, String instagram, String youtubeChannelId, String xHandle,
                List<RelationLookup> relations) {
            return new InfoLookup(true, kind, beginDate, beginPrecision, origin, website, instagram, youtubeChannelId,
                    xHandle, List.copyOf(relations));
        }

        public static InfoLookup none() {
            return new InfoLookup(false, null, null, null, null, null, null, null, null, List.of());
        }
    }

    // 아티스트 한 명의 조회 결과 전체. 한 트랜잭션으로 반영
    // 위키미디어를 조회하지 않았으면 image·banner·aliases·info가, Fanart.tv를 조회하지 못했으면 fanart가 null이고 기존 값 유지.
    // info는 이름 묶음 조회만 실패해도 null
    public record ArtistLookup(ImageLookup image, BannerLookup banner, MbidLookup mbid, List<AliasCandidate> aliases,
            FanartLookup fanart, InfoLookup info) {
    }

    private final ArtistRepository artistRepository;
    private final ArtistAliasRepository artistAliasRepository;
    private final ArtistRelationRepository artistRelationRepository;

    public ArtistImageWriter(ArtistRepository artistRepository, ArtistAliasRepository artistAliasRepository,
            ArtistRelationRepository artistRelationRepository) {
        this.artistRepository = artistRepository;
        this.artistAliasRepository = artistAliasRepository;
        this.artistRelationRepository = artistRelationRepository;
    }

    @Transactional
    public void record(Long artistId, ArtistLookup lookup, LocalDateTime checkedAt) {
        Artist artist = artistRepository.findById(artistId).orElseThrow();
        ImageLookup image = lookup.image();
        if (image != null && image.found()) {
            artist.applyFoundImage(image.wikidataId(), image.file(), image.author(), image.licenseName(),
                    image.licenseUrl(), image.width(), image.height(), checkedAt);
        } else if (image != null) {
            artist.applyNoImage(image.wikidataId(), checkedAt);
        }
        BannerLookup banner = lookup.banner();
        if (banner != null && banner.found()) {
            artist.applyFoundBanner(banner.file(), banner.author(), banner.licenseName(), banner.licenseUrl(),
                    checkedAt);
        } else if (banner != null) {
            artist.applyNoBanner(checkedAt);
        }
        // MBID가 바뀌면 이전 Fanart.tv 결과를 비우므로 Fanart.tv 반영보다 먼저
        recordMusicbrainzId(artist, lookup.mbid(), checkedAt);
        if (lookup.aliases() != null) {
            replaceAliases(artist, lookup.aliases());
        }
        if (lookup.fanart() != null) {
            artist.applyFanart(lookup.fanart().thumbUrl(), lookup.fanart().backgroundUrl(), checkedAt);
        }
        if (lookup.info() != null) {
            recordInfo(artist, lookup.info(), checkedAt);
        }
    }

    private void recordInfo(Artist artist, InfoLookup info, LocalDateTime checkedAt) {
        if (info.found()) {
            artist.applyInfo(info.kind(), info.beginDate(), info.beginPrecision(), info.origin(), info.website(),
                    info.instagram(), info.youtubeChannelId(), info.xHandle(), checkedAt);
        } else {
            artist.applyNoInfo(checkedAt);
        }
        artistRelationRepository.deleteByArtistId(artist.getId());
        for (RelationLookup relation : info.relations()) {
            artistRelationRepository.save(new ArtistRelation(artist, relation.relation(), (short) relation.position(),
                    relation.name(), relation.wikidataId(), relation.itunesArtistId()));
        }
    }

    private void recordMusicbrainzId(Artist artist, MbidLookup mbid, LocalDateTime checkedAt) {
        switch (mbid.outcome()) {
            case FOUND -> artist.recordMusicbrainzId(mbid.musicbrainzId(), mbid.source(), checkedAt);
            case NONE -> artist.recordMusicbrainzId(null, null, checkedAt);
            case NONE_ON_WIKIDATA -> artist.recordMusicbrainzIdMissingOnWikidata(checkedAt);
            case UNKNOWN -> {
            }
        }
    }

    // 수동 별칭은 유지하고, 나머지는 이번 조회 결과와 같아지도록 추가·교체·삭제
    private void replaceAliases(Artist artist, List<AliasCandidate> candidates) {
        Map<String, AliasCandidate> wanted = byNormalized(candidates);
        for (ArtistAlias existing : artistAliasRepository.findByArtistId(artist.getId())) {
            AliasCandidate candidate = wanted.remove(existing.getNormalized());
            if (existing.getSource() == ArtistAliasSource.MANUAL) {
                continue;
            }
            if (candidate == null) {
                artistAliasRepository.delete(existing);
            } else if (!candidate.alias().equals(existing.getAlias()) || candidate.source() != existing.getSource()) {
                existing.replace(candidate.alias(), candidate.source());
            }
        }
        wanted.forEach((normalized, candidate) -> artistAliasRepository.save(
                new ArtistAlias(artist, candidate.alias(), normalized, candidate.source())));
    }

    // 같은 정규화 값은 출처 우선순위가 높은 표기 하나만 남김
    private Map<String, AliasCandidate> byNormalized(List<AliasCandidate> candidates) {
        Map<String, AliasCandidate> result = new LinkedHashMap<>();
        candidates.stream()
                .filter(candidate -> candidate.alias() != null)
                .map(candidate -> new AliasCandidate(candidate.alias().trim(), candidate.source()))
                .filter(candidate -> !candidate.alias().isEmpty() && candidate.alias().length() <= ArtistAlias.MAX_LENGTH)
                .sorted(Comparator.comparing(AliasCandidate::source))
                .forEach(candidate -> {
                    String normalized = ArtistNames.normalize(candidate.alias());
                    if (!normalized.isEmpty() && normalized.length() <= ArtistAlias.MAX_LENGTH
                            && result.size() < MAX_ALIASES) {
                        result.putIfAbsent(normalized, candidate);
                    }
                });
        return result;
    }
}
