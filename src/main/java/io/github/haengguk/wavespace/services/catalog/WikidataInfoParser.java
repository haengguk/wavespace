package io.github.haengguk.wavespace.services.catalog;

import io.github.haengguk.wavespace.models.ArtistInfoKind;
import io.github.haengguk.wavespace.models.ArtistRelation;
import io.github.haengguk.wavespace.models.ArtistRelationType;
import io.github.haengguk.wavespace.models.DatePrecision;
import io.github.haengguk.wavespace.services.catalog.ArtistImageWriter.InfoLookup;
import io.github.haengguk.wavespace.services.catalog.ArtistImageWriter.RelationLookup;
import com.fasterxml.jackson.databind.JsonNode;

import java.time.DateTimeException;
import java.time.LocalDate;
import java.util.ArrayList;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.Set;
import java.util.regex.Pattern;

// 위키데이터 아티스트 항목에서 정보 카드 값을 읽는 순수 파서. 호출은 WikimediaClient, 조합 순서는 ArtistImageSyncService
final class WikidataInfoParser {

    static final String INSTANCE_OF = "P31";
    static final String HUMAN = "Q5";
    static final String BIRTH_DATE = "P569";
    static final String INCEPTION = "P571";
    static final String BIRTH_PLACE = "P19";
    static final String FORMATION_PLACE = "P740";
    static final String ORIGIN_COUNTRY = "P495";
    static final String CITIZENSHIP = "P27";
    static final String HAS_PART = "P527";
    static final String MEMBER_OF = "P463";
    static final String RECORD_LABEL = "P264";
    static final String WEBSITE = "P856";
    static final String INSTAGRAM = "P2003";
    static final String YOUTUBE_CHANNEL = "P2397";
    static final String X_USERNAME = "P2002";
    static final String COUNTRY = "P17";
    static final String APPLE_MUSIC_ARTIST = "P2850";
    static final String END_TIME = "P582";
    // 출생지에 병원이 선호 순위로 올라 있는 경우가 있어 출신 표기에서 건너뜀
    static final Set<String> FACILITY_TYPES = Set.of("Q16917");
    static final int MAX_ORIGIN_CANDIDATES = 3;

    static final int MAX_MEMBERS = 20;
    static final int MAX_MEMBER_OF = 3;
    static final int MAX_LABELS = 2;
    // 소속 그룹 후보는 P2850 확인 전이라 넉넉히 받되 한 번의 묶음 조회(50개)를 넘지 않게 제한
    static final int MAX_MEMBER_OF_CANDIDATES = 15;
    private static final int MAX_WEBSITE_LENGTH = 512;

    private static final Pattern INSTAGRAM_HANDLE = Pattern.compile("^[A-Za-z0-9._]{1,30}$");
    private static final Pattern X_HANDLE = Pattern.compile("^[A-Za-z0-9_]{1,15}$");
    private static final Pattern YOUTUBE_CHANNEL_ID = Pattern.compile("^UC[A-Za-z0-9_-]{22}$");
    private static final Pattern WIKIDATA_TIME = Pattern.compile("^\\+(\\d{4,})-(\\d{2})-(\\d{2})T");
    // 공연 출연진·화면 표기와 같은 한국어 우선
    private static final List<String> LABEL_LANGUAGES = List.of("ko", "en");

    // 본 항목에서 바로 읽는 값. 장소·멤버·그룹·레이블은 아직 Q-ID라 이름은 묶음 조회로 채움
    record InfoClaims(ArtistInfoKind kind, LocalDate beginDate, DatePrecision beginPrecision, List<String> originIds,
            List<String> memberIds, List<String> memberOfIds, List<String> labelIds, String website, String instagram,
            String youtubeChannelId, String xHandle) {

        static final InfoClaims EMPTY = new InfoClaims(null, null, null, List.of(), List.of(), List.of(), List.of(),
                null, null, null, null);

        // 이름을 알아야 하는 Q-ID. 출신 후보는 시설을 거르려고 모두
        List<String> relatedIds() {
            Set<String> ids = new LinkedHashSet<>(originIds);
            ids.addAll(memberIds);
            ids.addAll(memberOfIds);
            ids.addAll(labelIds);
            return List.copyOf(ids);
        }
    }

    // 이름 표기용으로 묶어 읽은 항목. 이름은 한국어 → 영어, Apple Music ID와 소속 국가는 없으면 null.
    // facility는 병원처럼 출신 지명으로 쓰지 않을 장소
    record RelatedEntity(String id, String label, Long itunesArtistId, String countryId, boolean facility) {

        RelatedEntity(String id, String label, Long itunesArtistId, String countryId) {
            this(id, label, itunesArtistId, countryId, false);
        }
    }

    private WikidataInfoParser() {
    }

    static InfoClaims claims(JsonNode entity) {
        JsonNode claims = entity.path("claims");
        List<String> kinds = entityIds(claims.path(INSTANCE_OF), false);
        ArtistInfoKind kind = kinds.contains(HUMAN) ? ArtistInfoKind.PERSON
                : kinds.isEmpty() ? null : ArtistInfoKind.GROUP;
        Optional<JsonNode> begin = kind == null ? Optional.empty()
                : preferredClaim(claims.path(kind == ArtistInfoKind.PERSON ? BIRTH_DATE : INCEPTION));
        LocalDate beginDate = null;
        DatePrecision precision = null;
        if (begin.isPresent()) {
            JsonNode value = begin.get().path("mainsnak").path("datavalue").path("value");
            precision = precisionOf(value.path("precision").asInt(0));
            beginDate = precision == null ? null : dateOf(value.path("time").asText(""));
        }

        // 출신 후보: 출생지·결성지 전부(선호 순위 먼저) → 출신 국가 → 국적
        Set<String> origins = new LinkedHashSet<>(limit(entityIds(claims.path(
                kind == ArtistInfoKind.PERSON ? BIRTH_PLACE : FORMATION_PLACE), false), MAX_ORIGIN_CANDIDATES));
        for (String property : List.of(ORIGIN_COUNTRY, CITIZENSHIP)) {
            preferredClaim(claims.path(property)).flatMap(WikidataInfoParser::entityId).ifPresent(origins::add);
        }

        List<String> members = kind == ArtistInfoKind.GROUP
                ? limit(entityIds(claims.path(HAS_PART), true), MAX_MEMBERS) : List.of();
        List<String> memberOf = kind == ArtistInfoKind.PERSON
                ? limit(entityIds(claims.path(MEMBER_OF), true), MAX_MEMBER_OF_CANDIDATES) : List.of();
        List<String> labels = limit(entityIds(claims.path(RECORD_LABEL), true), MAX_LABELS);

        return new InfoClaims(kind, beginDate, beginDate == null ? null : precision, List.copyOf(origins), members,
                memberOf, labels, website(claims.path(WEBSITE)), handle(claims.path(INSTAGRAM), INSTAGRAM_HANDLE),
                handle(claims.path(YOUTUBE_CHANNEL), YOUTUBE_CHANNEL_ID), handle(claims.path(X_USERNAME), X_HANDLE));
    }

    static RelatedEntity related(JsonNode entity) {
        JsonNode claims = entity.path("claims");
        Long itunesArtistId = stringValues(claims.path(APPLE_MUSIC_ARTIST)).stream()
                .filter(value -> value.matches("\\d{1,18}"))
                .map(Long::valueOf)
                .findFirst()
                .orElse(null);
        String country = preferredClaim(claims.path(COUNTRY)).flatMap(WikidataInfoParser::entityId).orElse(null);
        boolean facility = entityIds(claims.path(INSTANCE_OF), false).stream().anyMatch(FACILITY_TYPES::contains);
        return new RelatedEntity(entity.path("id").asText(""), label(entity.path("labels")), itunesArtistId, country,
                facility);
    }

    // 이름을 아는 첫 출신 후보. 병원 같은 시설은 건너뜀
    private static Optional<RelatedEntity> originPlace(InfoClaims claims, Map<String, RelatedEntity> related) {
        return claims.originIds().stream()
                .map(related::get)
                .filter(place -> place != null && place.label() != null && !place.facility())
                .findFirst();
    }

    // 장소가 국가가 아니면(소속 국가가 자기 자신이 아니면) '도시, 국가'로 쓰려고 국가 이름을 한 번 더 조회
    static Optional<String> originCountryId(InfoClaims claims, Map<String, RelatedEntity> related) {
        return originPlace(claims, related)
                .filter(place -> place.countryId() != null && !place.countryId().equals(place.id()))
                .map(RelatedEntity::countryId)
                .filter(country -> !related.containsKey(country));
    }

    static InfoLookup build(InfoClaims claims, Map<String, RelatedEntity> related) {
        String origin = originPlace(claims, related)
                .map(place -> {
                    RelatedEntity country = place.countryId() == null || place.countryId().equals(place.id())
                            ? null : related.get(place.countryId());
                    return country == null || country.label() == null || country.label().equals(place.label())
                            ? place.label() : place.label() + ", " + country.label();
                })
                .map(text -> truncate(text, ArtistRelation.MAX_NAME_LENGTH))
                .orElse(null);

        List<RelationLookup> relations = new ArrayList<>();
        addRelations(relations, ArtistRelationType.MEMBER, claims.memberIds(), related, MAX_MEMBERS, false);
        addRelations(relations, ArtistRelationType.MEMBER_OF, claims.memberOfIds(), related, MAX_MEMBER_OF, true);
        addRelations(relations, ArtistRelationType.LABEL, claims.labelIds(), related, MAX_LABELS, false);

        return InfoLookup.found(claims.kind(), claims.beginDate(), claims.beginPrecision(), origin, claims.website(),
                claims.instagram(), claims.youtubeChannelId(), claims.xHandle(), relations);
    }

    // 이름을 모르는 항목은 표기할 수 없어 뺌. 소속 그룹은 Apple Music ID가 있는 것만(학교·단체 제외)
    private static void addRelations(List<RelationLookup> target, ArtistRelationType type, List<String> ids,
            Map<String, RelatedEntity> related, int max, boolean requireItunes) {
        int position = 0;
        for (String id : ids) {
            RelatedEntity entity = related.get(id);
            if (entity == null || entity.label() == null || (requireItunes && entity.itunesArtistId() == null)) {
                continue;
            }
            position++;
            target.add(new RelationLookup(type, position, truncate(entity.label(), ArtistRelation.MAX_NAME_LENGTH),
                    id, entity.itunesArtistId()));
            if (position >= max) {
                return;
            }
        }
    }

    private static DatePrecision precisionOf(int precision) {
        if (precision >= 11) {
            return DatePrecision.DAY;
        }
        if (precision == 10) {
            return DatePrecision.MONTH;
        }
        return precision == 9 ? DatePrecision.YEAR : null;
    }

    // '+1993-05-00T00:00:00Z'처럼 모르는 월·일은 00이라 1로 채움. 기원전 값은 버림
    static LocalDate dateOf(String time) {
        var matcher = WIKIDATA_TIME.matcher(time);
        if (!matcher.find()) {
            return null;
        }
        try {
            int year = Integer.parseInt(matcher.group(1));
            int month = Math.max(1, Integer.parseInt(matcher.group(2)));
            int day = Math.max(1, Integer.parseInt(matcher.group(3)));
            return LocalDate.of(year, month, day);
        } catch (NumberFormatException | DateTimeException e) {
            return null;
        }
    }

    private static String website(JsonNode claims) {
        for (JsonNode claim : orderedClaims(claims)) {
            String value = claim.path("mainsnak").path("datavalue").path("value").asText("").trim();
            if (value.matches("(?i)^https?://\\S+$") && value.length() <= MAX_WEBSITE_LENGTH) {
                return value;
            }
        }
        return null;
    }

    private static String handle(JsonNode claims, Pattern format) {
        for (JsonNode claim : orderedClaims(claims)) {
            String value = claim.path("mainsnak").path("datavalue").path("value").asText("").trim();
            if (format.matcher(value).matches()) {
                return value;
            }
        }
        return null;
    }

    // currentOnly면 종료 시점(P582) 한정자가 있는 값(전 멤버·이전 레이블)을 뺌
    private static List<String> entityIds(JsonNode claims, boolean currentOnly) {
        Set<String> ids = new LinkedHashSet<>();
        for (JsonNode claim : orderedClaims(claims)) {
            if (currentOnly && claim.path("qualifiers").has(END_TIME)) {
                continue;
            }
            entityId(claim).ifPresent(ids::add);
        }
        return List.copyOf(ids);
    }

    private static List<String> stringValues(JsonNode claims) {
        List<String> values = new ArrayList<>();
        for (JsonNode claim : orderedClaims(claims)) {
            String value = claim.path("mainsnak").path("datavalue").path("value").asText("").trim();
            if (!value.isEmpty()) {
                values.add(value);
            }
        }
        return values;
    }

    private static Optional<JsonNode> preferredClaim(JsonNode claims) {
        return orderedClaims(claims).stream().findFirst();
    }

    // 폐기 순위와 값 없는 항목을 빼고 선호 순위를 앞으로. 같은 순위는 위키데이터 순서 유지
    private static List<JsonNode> orderedClaims(JsonNode claims) {
        List<JsonNode> preferred = new ArrayList<>();
        List<JsonNode> normal = new ArrayList<>();
        for (JsonNode claim : claims) {
            String rank = claim.path("rank").asText("normal");
            if ("deprecated".equals(rank) || !"value".equals(claim.path("mainsnak").path("snaktype").asText(""))) {
                continue;
            }
            ("preferred".equals(rank) ? preferred : normal).add(claim);
        }
        preferred.addAll(normal);
        return preferred;
    }

    private static Optional<String> entityId(JsonNode claim) {
        String id = claim.path("mainsnak").path("datavalue").path("value").path("id").asText("");
        return id.matches("Q\\d+") ? Optional.of(id) : Optional.empty();
    }

    private static String label(JsonNode labels) {
        for (String language : LABEL_LANGUAGES) {
            String value = labels.path(language).path("value").asText("").trim();
            if (!value.isEmpty()) {
                return value;
            }
        }
        return null;
    }

    private static List<String> limit(List<String> values, int max) {
        return values.size() <= max ? values : List.copyOf(values.subList(0, max));
    }

    private static String truncate(String value, int max) {
        return value.length() <= max ? value : value.substring(0, max);
    }
}
