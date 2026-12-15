package io.github.haengguk.wavespace.services.catalog;

import io.github.haengguk.wavespace.services.catalog.ArtistLabelParser.Kind;
import io.github.haengguk.wavespace.services.catalog.ArtistLabelParser.ParsedLabel;
import org.junit.jupiter.api.Test;

import java.util.List;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.tuple;

class ArtistLabelParserTests {

    @Test
    void 권리자는_레이블이고_under_license_to_뒤는_유통사이다() {
        assertThat(ArtistLabelParser.parse("℗ 2021 EMA Recordings, under license to YG PLUS")).containsExactly(
                new ParsedLabel(Kind.LABEL, "EMA Recordings", "emarecordings"),
                new ParsedLabel(Kind.DISTRIBUTOR, "YG PLUS", "ygplus"));
    }

    @Test
    void 쉼표가_없거나_licence_철자여도_유통사를_나눈다() {
        assertThat(ArtistLabelParser.parse("Your Summer under licence to Genie Music Corporation")).containsExactly(
                new ParsedLabel(Kind.LABEL, "Your Summer", "yoursummer"),
                new ParsedLabel(Kind.DISTRIBUTOR, "Genie Music Corporation", "geniemusiccorporation"));
        assertThat(ArtistLabelParser.parse("℗ 2019 Your Summer,under exclusive license to Kakao Entertainment"))
                .extracting(ParsedLabel::name)
                .containsExactly("Your Summer", "Kakao Entertainment");
        assertThat(ArtistLabelParser.parse("℗ 2022 Sound Republica, under licenses to YG PLUS"))
                .extracting(ParsedLabel::kind, ParsedLabel::name)
                .containsExactly(tuple(Kind.LABEL, "Sound Republica"), tuple(Kind.DISTRIBUTOR, "YG PLUS"));
    }

    @Test
    void 권리자가_여럿이면_모두_레이블이고_숫자만인_조각과_회사_형태_꼬리는_버린다() {
        assertThat(ArtistLabelParser.parse(
                "℗ 2019 CADEJO, WONDERFUL WORLD RECORDS, 22, Stone Music Entertainment, Inc., under license to POCLANOS"))
                .extracting(ParsedLabel::kind, ParsedLabel::name)
                .containsExactly(
                        tuple(Kind.LABEL, "CADEJO"),
                        tuple(Kind.LABEL, "WONDERFUL WORLD RECORDS"),
                        tuple(Kind.LABEL, "Stone Music Entertainment"),
                        tuple(Kind.DISTRIBUTOR, "POCLANOS"));
    }

    @Test
    void 빗금이나_앞뒤_공백_있는_앤드로_이은_공동_권리자는_따로_나눈다() {
        assertThat(ArtistLabelParser.parseAll(List.of("℗ 2016 Damnably / Beach Town Music",
                "℗ 2018 Damnably/Electric Muse", "℗ 2019 Damnably & Say Sue Me", "℗ 2020 R&B Records"), "Say Sue Me"))
                .extracting(ParsedLabel::name)
                .containsExactly("Damnably", "Beach Town Music", "Electric Muse", "R&B Records");
    }

    @Test
    void 기호와_연도와_상투_문구를_지운다() {
        assertThat(ArtistLabelParser.parse("This Compilation ℗ 2010-2012 ℗ BGBG Records. All rights reserved."))
                .containsExactly(new ParsedLabel(Kind.LABEL, "BGBG Records", "bgbgrecords"));
        assertThat(ArtistLabelParser.parse("(P) 2020 (주)블렌딩")).extracting(ParsedLabel::name)
                .containsExactly("(주)블렌딩");
        assertThat(ArtistLabelParser.parse("℗ 2024")).isEmpty();
        assertThat(ArtistLabelParser.parse(null)).isEmpty();
    }

    @Test
    void 여러_앨범을_합치면_이름마다_하나이고_아티스트_자신의_이름으로_낸_발매는_빠진다() {
        List<ParsedLabel> labels = ArtistLabelParser.parseAll(List.of(
                "℗ 2019 BULGOGIDISCO",
                "℗ 2021 EMA Recordings, under license to YG PLUS",
                "℗ 2022 EMA Recordings, under license to YG PLUS",
                "℗ 2023 BULPAN ENT, under license to POCLANOS"), "BULGOGI DISCO");

        assertThat(labels).extracting(ParsedLabel::name)
                .containsExactly("EMA Recordings", "YG PLUS", "BULPAN ENT", "POCLANOS");
    }
}
