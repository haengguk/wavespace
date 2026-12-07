package io.github.haengguk.wavespace.services.catalog;

import io.github.haengguk.wavespace.services.catalog.WikimediaClient.CommonsFile;
import org.junit.jupiter.api.Test;

import java.util.List;

import static org.assertj.core.api.Assertions.assertThat;

class ArtistBannerSelectorTests {

    private static final List<String> SINGER = List.of("Singer");

    private static CommonsFile file(String name, int width, int height) {
        return new CommonsFile(name, "김사진", "CC BY-SA 4.0", "https://creativecommons.org/licenses/by-sa/4.0",
                width, height, "image/jpeg");
    }

    private static List<List<String>> names(String... names) {
        return List.of(names).stream().map(name -> List.of(name.toLowerCase().split(" "))).toList();
    }

    @Test
    void 세로_사진_작은_사진_비사진_파일_비허용_라이선스는_후보에서_뺀다() {
        List<CommonsFile> candidates = List.of(
                file("Singer portrait.jpg", 1200, 1800),
                file("Singer small wide.jpg", 900, 500),
                file("Singer too wide panorama.jpg", 4000, 1000),
                file("Singer band logo.png", 2000, 1000),
                file("Singer album cover wide.jpg", 2000, 1000),
                file("Map of countries where Singer has performed.png", 2000, 1000),
                new CommonsFile("Singer NC.jpg", "작가", "CC BY-NC 4.0", "", 2000, 1000, "image/jpeg"),
                new CommonsFile("Singer no author.jpg", "", "CC BY 4.0", "", 2000, 1000, "image/jpeg"),
                new CommonsFile("Singer vector.svg", "작가", "CC BY 4.0", "", 2000, 1000, "image/svg+xml"));

        assertThat(ArtistBannerSelector.select(candidates, null, null, SINGER)).isEmpty();
    }

    @Test
    void 카메라_원본_4대3_사진은_띠에서_인물이_대부분_잘리므로_뺀다() {
        assertThat(ArtistBannerSelector.select(List.of(file("Singer live 1.jpg", 3456, 2592)), null, null, SINGER))
                .isEmpty();
        assertThat(ArtistBannerSelector.select(List.of(file("Singer live 2.jpg", 2048, 1365)), null, null, SINGER))
                .isPresent();
    }

    @Test
    void 파일_이름에_아티스트_이름이나_별칭이_없으면_분류에_있어도_쓰지_않는다() {
        CommonsFile street = file("The street where the Gallagher brothers used to live.jpg", 2400, 1200);
        CommonsFile alias = file("Liam Gallagher at Knebworth.jpg", 2400, 1200);

        assertThat(ArtistBannerSelector.select(List.of(street), null, null, List.of("Oasis"))).isEmpty();
        assertThat(ArtistBannerSelector.select(List.of(street, alias), null, null,
                List.of("Oasis", "Liam Gallagher"))).contains(alias);
    }

    @Test
    void 짧은_라틴_이름은_단어로만_맞추고_긴_이름과_한글_이름은_붙여_쓴_파일도_맞춘다() {
        assertThat(ArtistBannerSelector.namesArtist("Seoul stadium concert.jpg", names("IU"))).isFalse();
        assertThat(ArtistBannerSelector.namesArtist("IU at Seoul stadium.jpg", names("IU"))).isTrue();
        assertThat(ArtistBannerSelector.namesArtist("FrankOcean_live.jpg", names("Frank Ocean"))).isTrue();
        assertThat(ArtistBannerSelector.namesArtist("아이유콘서트 2019.jpg", names("아이유"))).isTrue();
        assertThat(ArtistBannerSelector.namesArtist("Ocean waves.jpg", names("Frank Ocean"))).isFalse();
    }

    @Test
    void 위키데이터_페이지_배너는_이름이_없어도_후보이고_가점을_준다() {
        CommonsFile banner = file("Page banner.jpg", 1400, 600);
        CommonsFile wide = file("Singer concert.jpg", 2400, 1200);

        assertThat(ArtistBannerSelector.select(List.of(wide, banner), null, "page banner.jpg", SINGER))
                .contains(banner);
    }

    @Test
    void 넓을수록_프로필과_다를수록_고해상도_공연_사진일수록_우선한다() {
        CommonsFile profile = file("Singer 2020.jpg", 2400, 1200);
        CommonsFile narrow = file("Singer 2019.jpg", 2000, 1400);
        CommonsFile stage = file("Singer live in Seoul.jpg", 2400, 1200);
        CommonsFile plain = file("Singer 2018.jpg", 2400, 1200);

        assertThat(ArtistBannerSelector.select(List.of(profile, narrow, plain, stage), "Singer_2020.jpg", null, SINGER))
                .contains(stage);
        assertThat(ArtistBannerSelector.score(narrow, null, null))
                .isLessThan(ArtistBannerSelector.score(plain, null, null));
        assertThat(ArtistBannerSelector.score(profile, "Singer 2020.jpg", null))
                .isLessThan(ArtistBannerSelector.score(plain, "Singer 2020.jpg", null));
    }

    @Test
    void 작성자를_몰라도_CC0_가로_사진은_쓴다() {
        CommonsFile free = new CommonsFile("Singer free.jpg", "", "CC0", "", 2000, 1000, "image/jpeg");

        assertThat(ArtistBannerSelector.select(List.of(free), null, null, SINGER)).contains(free);
    }

    @Test
    void 점수가_같으면_넓은_사진_그다음_파일_이름_순으로_늘_같은_결과다() {
        CommonsFile b = file("Singer B.jpg", 2000, 1000);
        CommonsFile a = file("Singer A.jpg", 2000, 1000);
        CommonsFile wider = file("Singer C.jpg", 2200, 1100);

        assertThat(ArtistBannerSelector.select(List.of(b, a), null, null, SINGER)).contains(a);
        assertThat(ArtistBannerSelector.select(List.of(b, a, wider), null, null, SINGER)).contains(wider);
    }
}
