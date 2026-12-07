package io.github.haengguk.wavespace.services;

import org.junit.jupiter.api.Test;

import java.time.LocalDate;

import static org.assertj.core.api.Assertions.assertThat;

class OgTextTests {

    @Test
    void 공백과_줄바꿈은_한_칸으로_줄이고_앞뒤를_정리한다() {
        assertThat(OgText.clean("  첫 줄\n\n둘째\t줄  ")).isEqualTo("첫 줄 둘째 줄");
        assertThat(OgText.clean(null)).isEmpty();
    }

    @Test
    void 지정한_글자_수를_넘으면_자르고_말줄임표를_붙인다() {
        assertThat(OgText.truncate("가".repeat(100), 100)).isEqualTo("가".repeat(100));
        assertThat(OgText.truncate("가".repeat(101), 100)).isEqualTo("가".repeat(100) + "…");
    }

    @Test
    void 자를_때_이모지가_중간에서_깨지지_않는다() {
        String text = "😀".repeat(5);

        assertThat(OgText.truncate(text, 3)).isEqualTo("😀😀😀…");
    }

    @Test
    void 평가가_없으면_별점_대신_안내_문구를_쓴다() {
        assertThat(OgText.ratingSummary(0, 0.0)).isEqualTo("아직 평가가 없어요");
        assertThat(OgText.ratingSummary(12, 3.4)).isEqualTo("★ 3.4 (평가 12)");
        assertThat(OgText.stars(4)).isEqualTo("★ 4.0");
    }

    @Test
    void 애플_커버_주소는_600_크기로_바꾸고_그_밖의_주소는_그대로_둔다() {
        assertThat(OgText.cover600("https://is1-ssl.mzstatic.com/image/thumb/Music/a/100x100bb.jpg"))
                .isEqualTo("https://is1-ssl.mzstatic.com/image/thumb/Music/a/600x600bb.jpg");
        assertThat(OgText.cover600("https://example.com/cover.png")).isEqualTo("https://example.com/cover.png");
        assertThat(OgText.cover600(null)).isNull();
        assertThat(OgText.cover600(" ")).isNull();
    }

    @Test
    void 공연_기간은_하루면_날짜_하나_같은_해면_끝_연도를_뺀다() {
        assertThat(OgText.dateRange(LocalDate.of(2026, 12, 20), LocalDate.of(2026, 12, 20))).isEqualTo("2026.12.20");
        assertThat(OgText.dateRange(LocalDate.of(2026, 12, 20), LocalDate.of(2026, 12, 21)))
                .isEqualTo("2026.12.20 – 12.21");
        assertThat(OgText.dateRange(LocalDate.of(2026, 12, 31), LocalDate.of(2027, 1, 2)))
                .isEqualTo("2026.12.31 – 2027.01.02");
    }

    @Test
    void 빈_조각은_건너뛰고_잇는다() {
        assertThat(OgText.join("가", null, " ", "나")).isEqualTo("가 · 나");
        assertThat(OgText.join()).isEmpty();
    }
}
