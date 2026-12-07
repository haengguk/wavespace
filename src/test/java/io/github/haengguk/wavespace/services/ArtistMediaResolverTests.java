package io.github.haengguk.wavespace.services;

import io.github.haengguk.wavespace.config.FanartProperties;
import io.github.haengguk.wavespace.dto.ArtistBannerDto;
import io.github.haengguk.wavespace.dto.ArtistImageDto;
import io.github.haengguk.wavespace.models.Artist;
import io.github.haengguk.wavespace.models.ArtistMediaSource;
import org.junit.jupiter.api.Test;

import java.time.Duration;
import java.time.LocalDateTime;

import static org.assertj.core.api.Assertions.assertThat;

class ArtistMediaResolverTests {

    private static final String THUMB = "https://assets.fanart.tv/fanart/music/m/artistthumb/a.jpg";
    private static final String BACKGROUND = "https://assets.fanart.tv/fanart/music/m/artistbackground/b.jpg";
    private static final LocalDateTime NOW = LocalDateTime.of(2026, 12, 4, 12, 0);

    private final ArtistMediaResolver fanartOn = resolver("project-key");
    private final ArtistMediaResolver fanartOff = resolver("");

    private static ArtistMediaResolver resolver(String apiKey) {
        return new ArtistMediaResolver(new FanartProperties(apiKey, "", Duration.ZERO, Duration.ZERO, 0,
                Duration.ZERO, Duration.ofDays(30), Duration.ofDays(14)));
    }

    private static Artist withEverything() {
        Artist artist = new Artist(1L, "가수");
        artist.applyFoundImage("Q1", "Photo.jpg", "김사진", "CC BY 4.0", "https://license", 800, 1000, NOW);
        artist.applyFoundBanner("Stage.jpg", "이무대", "CC BY-SA 4.0", "https://license-sa", NOW);
        artist.applyFanart(THUMB, BACKGROUND, NOW);
        return artist;
    }

    @Test
    void 키가_있으면_Fanart_tv를_먼저_쓰고_크레딧_칸은_비운다() {
        Artist artist = withEverything();

        assertThat(fanartOn.image(artist)).isEqualTo(ArtistImageDto.fanart(THUMB));
        assertThat(fanartOn.banner(artist)).isEqualTo(new ArtistBannerDto(ArtistMediaSource.FANART, BACKGROUND, null,
                30, null, null, null));
    }

    @Test
    void 키를_비우면_저장된_Fanart_tv_값이_있어도_위키미디어로_바로_돌아간다() {
        Artist artist = withEverything();

        assertThat(fanartOff.image(artist)).isEqualTo(ArtistImageDto.commons(ArtistMediaSource.WIKIMEDIA, "Photo.jpg",
                "김사진", "CC BY 4.0", "https://license"));
        assertThat(fanartOff.banner(artist)).isEqualTo(new ArtistBannerDto(ArtistMediaSource.WIKIMEDIA, null,
                "Stage.jpg", 30, "이무대", "CC BY-SA 4.0", "https://license-sa"));
    }

    @Test
    void Fanart_tv에_한쪽만_있으면_빈_쪽은_위키미디어로_채워_출처가_섞인다() {
        Artist artist = withEverything();
        artist.applyFanart(THUMB, null, NOW);

        assertThat(fanartOn.image(artist).source()).isEqualTo(ArtistMediaSource.FANART);
        assertThat(fanartOn.banner(artist).source()).isEqualTo(ArtistMediaSource.WIKIMEDIA);
    }

    @Test
    void 관리자가_지정한_사진은_Fanart_tv보다_앞선다() {
        Artist artist = withEverything();
        artist.setImageSource(ArtistMediaSource.MANUAL);
        artist.setBannerSource(ArtistMediaSource.MANUAL);
        artist.setBannerFocusY((short) 70);

        assertThat(fanartOn.image(artist).source()).isEqualTo(ArtistMediaSource.MANUAL);
        assertThat(fanartOn.image(artist).fileName()).isEqualTo("Photo.jpg");
        assertThat(fanartOn.banner(artist).focusY()).isEqualTo(70);
    }

    @Test
    void 쓸_사진이_없거나_아티스트가_없으면_null이다() {
        Artist artist = new Artist(2L, "사진 없는 가수");

        assertThat(fanartOn.image(artist)).isNull();
        assertThat(fanartOn.banner(artist)).isNull();
        assertThat(fanartOn.image(null)).isNull();
        assertThat(fanartOn.banner(null)).isNull();
    }

    @Test
    void 주소_하나만_필요한_곳에는_Fanart_tv_주소나_위키미디어_썸네일_주소를_준다() {
        Artist artist = withEverything();
        artist.applyFoundImage("Q1", "Live photo é.jpg", "김사진", "CC BY 4.0", "https://license", 800, 1000, NOW);

        assertThat(fanartOn.imageUrl(artist)).isEqualTo(THUMB);
        assertThat(fanartOff.imageUrl(artist))
                .isEqualTo("https://commons.wikimedia.org/wiki/Special:FilePath/Live%20photo%20%C3%A9.jpg?width=330");
        assertThat(fanartOn.imageUrl(new Artist(3L, "사진 없는 가수"))).isNull();
        assertThat(fanartOn.imageUrl(null)).isNull();
    }

    @Test
    void 출처_칸이_비어_있는_옛_위키미디어_사진도_위키미디어로_내려_준다() {
        Artist artist = withEverything();
        artist.setImageSource(null);

        assertThat(fanartOff.image(artist).source()).isEqualTo(ArtistMediaSource.WIKIMEDIA);
    }
}
