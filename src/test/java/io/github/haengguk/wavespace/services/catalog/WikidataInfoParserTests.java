package io.github.haengguk.wavespace.services.catalog;

import io.github.haengguk.wavespace.models.ArtistInfoKind;
import io.github.haengguk.wavespace.models.ArtistRelationType;
import io.github.haengguk.wavespace.models.DatePrecision;
import io.github.haengguk.wavespace.services.catalog.ArtistImageWriter.InfoLookup;
import io.github.haengguk.wavespace.services.catalog.ArtistImageWriter.RelationLookup;
import io.github.haengguk.wavespace.services.catalog.WikidataInfoParser.InfoClaims;
import io.github.haengguk.wavespace.services.catalog.WikidataInfoParser.RelatedEntity;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import org.junit.jupiter.api.Test;

import java.time.LocalDate;
import java.util.List;
import java.util.Map;
import java.util.stream.Collectors;
import java.util.stream.IntStream;

import static org.assertj.core.api.Assertions.assertThat;

class WikidataInfoParserTests {

    private static final ObjectMapper MAPPER = new ObjectMapper();

    private static JsonNode json(String text) {
        try {
            return MAPPER.readTree(text);
        } catch (Exception e) {
            throw new IllegalArgumentException(e);
        }
    }

    private static String item(String id) {
        return "{\"mainsnak\":{\"snaktype\":\"value\",\"datavalue\":{\"value\":{\"id\":\"%s\"}}},\"rank\":\"normal\"}"
                .formatted(id);
    }

    private static String endedItem(String id) {
        return ("{\"mainsnak\":{\"snaktype\":\"value\",\"datavalue\":{\"value\":{\"id\":\"%s\"}}},\"rank\":\"normal\","
                + "\"qualifiers\":{\"P582\":[{}]}}").formatted(id);
    }

    private static String text(String value, String rank) {
        return "{\"mainsnak\":{\"snaktype\":\"value\",\"datavalue\":{\"value\":\"%s\"}},\"rank\":\"%s\"}"
                .formatted(value, rank);
    }

    private static String time(String value, int precision) {
        return ("{\"mainsnak\":{\"snaktype\":\"value\",\"datavalue\":{\"value\":{\"time\":\"%s\",\"precision\":%d}}},"
                + "\"rank\":\"normal\"}").formatted(value, precision);
    }

    private static RelatedEntity related(String id, String label, Long itunesArtistId, String countryId) {
        return new RelatedEntity(id, label, itunesArtistId, countryId);
    }

    @Test
    void 사람은_생년월일과_출생지를_읽고_도시가_국가가_아니면_국가를_붙인다() {
        InfoClaims claims = WikidataInfoParser.claims(json("""
                {"id":"Q1","claims":{
                  "P31":[%s],
                  "P569":[%s],
                  "P19":[%s],
                  "P27":[%s]
                }}
                """.formatted(item("Q5"), time("+1993-05-16T00:00:00Z", 11), item("Q8684"), item("Q884"))));

        assertThat(claims.kind()).isEqualTo(ArtistInfoKind.PERSON);
        assertThat(claims.beginDate()).isEqualTo(LocalDate.of(1993, 5, 16));
        assertThat(claims.beginPrecision()).isEqualTo(DatePrecision.DAY);
        assertThat(claims.relatedIds()).containsExactly("Q8684", "Q884");

        Map<String, RelatedEntity> related = Map.of("Q8684", related("Q8684", "서울", null, "Q884"));
        assertThat(WikidataInfoParser.originCountryId(claims, related)).contains("Q884");

        InfoLookup info = WikidataInfoParser.build(claims, Map.of(
                "Q8684", related("Q8684", "서울", null, "Q884"),
                "Q884", related("Q884", "대한민국", null, "Q884")));
        assertThat(info.found()).isTrue();
        assertThat(info.origin()).isEqualTo("서울, 대한민국");
    }

    @Test
    void 출생지에_병원이_선호_순위로_있어도_건너뛰고_다음_지명을_쓴다() {
        InfoClaims claims = WikidataInfoParser.claims(json("""
                {"claims":{"P31":[%s],"P19":[%s,{"mainsnak":{"snaktype":"value","datavalue":{"value":{"id":"Q7270242"}}},
                  "rank":"preferred"}]}}
                """.formatted(item("Q5"), item("Q84"))));
        RelatedEntity hospital = WikidataInfoParser.related(json("""
                {"id":"Q7270242","labels":{"en":{"value":"Queen Charlotte's Hospital"}},
                 "claims":{"P31":[%s],"P17":[%s]}}
                """.formatted(item("Q16917"), item("Q145"))));

        assertThat(claims.originIds()).containsExactly("Q7270242", "Q84");
        assertThat(hospital.facility()).isTrue();
        Map<String, RelatedEntity> related = Map.of(
                "Q7270242", hospital,
                "Q84", related("Q84", "런던", null, "Q145"),
                "Q145", related("Q145", "영국", null, "Q145"));
        assertThat(WikidataInfoParser.build(claims, related).origin()).isEqualTo("런던, 영국");
    }

    @Test
    void 날짜_정밀도가_월이나_연이면_모르는_자리를_1로_채우고_연보다_낮으면_버린다() {
        InfoClaims month = WikidataInfoParser.claims(json("""
                {"claims":{"P31":[%s],"P571":[%s]}}
                """.formatted(item("Q215380"), time("+2015-07-00T00:00:00Z", 10))));
        InfoClaims year = WikidataInfoParser.claims(json("""
                {"claims":{"P31":[%s],"P571":[%s]}}
                """.formatted(item("Q215380"), time("+2015-00-00T00:00:00Z", 9))));
        InfoClaims decade = WikidataInfoParser.claims(json("""
                {"claims":{"P31":[%s],"P571":[%s]}}
                """.formatted(item("Q215380"), time("+2010-00-00T00:00:00Z", 8))));

        assertThat(month.kind()).isEqualTo(ArtistInfoKind.GROUP);
        assertThat(month.beginDate()).isEqualTo(LocalDate.of(2015, 7, 1));
        assertThat(month.beginPrecision()).isEqualTo(DatePrecision.MONTH);
        assertThat(year.beginDate()).isEqualTo(LocalDate.of(2015, 1, 1));
        assertThat(year.beginPrecision()).isEqualTo(DatePrecision.YEAR);
        assertThat(decade.beginDate()).isNull();
        assertThat(decade.beginPrecision()).isNull();
    }

    @Test
    void 그룹은_종료_한정자가_있는_전_멤버와_이전_레이블을_빼고_멤버는_20명까지() {
        String members = IntStream.rangeClosed(1, 25).mapToObj(i -> item("Q" + (100 + i)))
                .collect(Collectors.joining(","));
        InfoClaims claims = WikidataInfoParser.claims(json("""
                {"claims":{
                  "P31":[%s],
                  "P527":[%s,%s],
                  "P264":[%s,%s,%s,%s]
                }}
                """.formatted(item("Q215380"), endedItem("Q99"), members, endedItem("Q200"), item("Q201"),
                item("Q202"), item("Q203"))));

        assertThat(claims.memberIds()).hasSize(20).doesNotContain("Q99").startsWith("Q101");
        assertThat(claims.labelIds()).containsExactly("Q201", "Q202");
        assertThat(claims.memberOfIds()).isEmpty();
    }

    @Test
    void 소속_그룹은_Apple_Music_ID가_있는_대상만_3개까지_남기고_이름은_한국어가_없으면_영어() {
        InfoClaims claims = WikidataInfoParser.claims(json("""
                {"claims":{"P31":[%s],"P463":[%s,%s,%s,%s,%s]}}
                """.formatted(item("Q5"), item("Q10"), item("Q11"), item("Q12"), item("Q13"), item("Q14"))));
        RelatedEntity school = WikidataInfoParser.related(json("""
                {"id":"Q10","labels":{"ko":{"value":"예술학교"}},"claims":{}}
                """));
        RelatedEntity group = WikidataInfoParser.related(json("""
                {"id":"Q11","labels":{"en":{"value":"Big Group"}},
                 "claims":{"P2850":[%s]}}
                """.formatted(text("123456", "normal"))));

        assertThat(school.itunesArtistId()).isNull();
        assertThat(group.label()).isEqualTo("Big Group");
        assertThat(group.itunesArtistId()).isEqualTo(123456L);

        InfoLookup info = WikidataInfoParser.build(claims, Map.of(
                "Q10", school,
                "Q11", group,
                "Q12", related("Q12", "둘째 그룹", 2L, null),
                "Q13", related("Q13", "셋째 그룹", 3L, null),
                "Q14", related("Q14", "넷째 그룹", 4L, null)));
        assertThat(info.relations()).extracting(RelationLookup::relation, RelationLookup::name,
                        RelationLookup::position)
                .containsExactly(
                        org.assertj.core.groups.Tuple.tuple(ArtistRelationType.MEMBER_OF, "Big Group", 1),
                        org.assertj.core.groups.Tuple.tuple(ArtistRelationType.MEMBER_OF, "둘째 그룹", 2),
                        org.assertj.core.groups.Tuple.tuple(ArtistRelationType.MEMBER_OF, "셋째 그룹", 3));
    }

    @Test
    void 웹사이트와_SNS는_형식이_맞는_값만_선호_순위부터_쓴다() {
        InfoClaims claims = WikidataInfoParser.claims(json("""
                {"claims":{
                  "P31":[%s],
                  "P856":[%s,%s],
                  "P2003":[%s,%s],
                  "P2397":[%s,%s],
                  "P2002":[%s]
                }}
                """.formatted(item("Q215380"),
                text("ftp://old.example.com", "normal"), text("https://example.com/", "normal"),
                text("bad handle!", "preferred"), text("good.handle_1", "normal"),
                text("UCshort", "normal"), text("UCLkAepWjdylmXSltofFvsYQ", "normal"),
                text("waytoolonghandle_x", "normal"))));

        assertThat(claims.website()).isEqualTo("https://example.com/");
        assertThat(claims.instagram()).isEqualTo("good.handle_1");
        assertThat(claims.youtubeChannelId()).isEqualTo("UCLkAepWjdylmXSltofFvsYQ");
        assertThat(claims.xHandle()).isNull();
    }

    @Test
    void 폐기_순위는_건너뛰고_이름을_모르는_멤버는_뺀다() {
        InfoClaims claims = WikidataInfoParser.claims(json("""
                {"claims":{"P31":[%s],"P527":[%s,%s],"P740":[{"mainsnak":{"snaktype":"value",
                  "datavalue":{"value":{"id":"Q1"}}},"rank":"deprecated"},%s]}}
                """.formatted(item("Q215380"), item("Q20"), item("Q21"), item("Q884"))));

        assertThat(claims.originIds()).containsExactly("Q884");
        InfoLookup info = WikidataInfoParser.build(claims, Map.of(
                "Q20", related("Q20", "멤버", 20L, null),
                "Q884", related("Q884", "대한민국", null, "Q884")));
        assertThat(info.origin()).isEqualTo("대한민국");
        assertThat(info.relations()).extracting(RelationLookup::wikidataId).containsExactly("Q20");
        assertThat(info.relations()).extracting(RelationLookup::itunesArtistId).containsExactly(20L);
        assertThat(List.of(info.kind())).containsExactly(ArtistInfoKind.GROUP);
    }
}
