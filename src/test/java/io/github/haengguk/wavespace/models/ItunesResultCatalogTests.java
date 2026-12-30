package io.github.haengguk.wavespace.models;

import io.github.haengguk.wavespace.dto.ItunesResponseDto.ItunesResultDto;
import org.junit.jupiter.api.Test;

import java.time.LocalDate;

import static org.assertj.core.api.Assertions.assertThat;

class ItunesResultCatalogTests {

    @Test
    void 곡_변환은_아티스트_앨범_ID와_스토어_정보를_담는다() {
        ItunesResultDto result = new ItunesResultDto();
        result.setTrackId(11L);
        result.setArtistId(22L);
        result.setCollectionId(33L);
        result.setTrackViewUrl("https://music.apple.com/kr/album/song/33?i=11&uo=4");

        Song song = result.toSong();

        assertThat(song.getItunesArtistId()).isEqualTo(22L);
        assertThat(song.getItunesCollectionId()).isEqualTo(33L);
        assertThat(song.getStoreUrl()).isEqualTo("https://music.apple.com/kr/album/song/33?i=11&uo=4");
        assertThat(song.getStoreCountry()).isEqualTo("KR");
        assertThat(song.getCatalogStatus()).isEqualTo(CatalogStatus.ACTIVE);
        assertThat(song.getMetadataCheckedAt()).isNotNull();
    }

    @Test
    void 스토어_주소가_없거나_국가를_알_수_없으면_스토어_국가는_null이다() {
        ItunesResultDto noUrl = new ItunesResultDto();
        ItunesResultDto odd = new ItunesResultDto();
        odd.setTrackViewUrl("https://music.apple.com/album/song/33");
        ItunesResultDto broken = new ItunesResultDto();
        broken.setTrackViewUrl("not a url ::");

        assertThat(noUrl.storeCountry()).isNull();
        assertThat(odd.storeCountry()).isNull();
        assertThat(broken.storeCountry()).isNull();
    }

    @Test
    void 앨범_변환은_발매일의_날짜_부분과_이름_끝의_발매_형태를_담는다() {
        Album single = album("Supernova - Single", "2026-11-27T08:00:00Z").toAlbum();
        Album ep = album("Whiplash - EP", "2026-10-21T07:00:00Z").toAlbum();
        Album full = album("Armageddon", "2024-05-27T07:00:00Z").toAlbum();

        // UTC 시각을 한국 시간으로 옮기지 않고 스토어 표기 날짜 그대로
        assertThat(single.getReleaseDate()).isEqualTo(LocalDate.of(2026, 11, 27));
        assertThat(single.getReleaseYear()).isEqualTo(2026);
        assertThat(single.getRecordType()).isEqualTo(RecordType.SINGLE);
        assertThat(ep.getRecordType()).isEqualTo(RecordType.EP);
        assertThat(full.getRecordType()).isEqualTo(RecordType.ALBUM);
        assertThat(full.getReleaseDate()).isEqualTo(LocalDate.of(2024, 5, 27));
    }

    @Test
    void 발매일을_알_수_없으면_날짜는_null이고_이름이_없으면_형태도_null이다() {
        Album noDate = album("Album", null).toAlbum();
        Album yearOnly = album("Album", "2024").toAlbum();
        Album broken = album(null, "2024-13-40T00:00:00Z").toAlbum();

        assertThat(noDate.getReleaseDate()).isNull();
        assertThat(noDate.getReleaseYear()).isNull();
        assertThat(yearOnly.getReleaseDate()).isNull();
        assertThat(yearOnly.getReleaseYear()).isEqualTo(2024);
        assertThat(broken.getReleaseDate()).isNull();
        assertThat(broken.getRecordType()).isNull();
        // ' - Single'이 이름 중간에 있으면 싱글이 아님
        assertThat(RecordType.fromCollectionName("Live - Single Night")).isEqualTo(RecordType.ALBUM);
        assertThat(RecordType.fromCollectionName("  ")).isNull();
    }

    @Test
    void 열보다_긴_글자는_잘라서_담고_긴_주소는_비운다() {
        ItunesResultDto result = album("앨".repeat(261), "2024-05-27T07:00:00Z");
        result.setTrackId(11L);
        // 255번째 자리에서 이모지가 반으로 나뉘는 제목
        result.setTrackName("a".repeat(254) + "🎵 노래");
        result.setArtistName("가".repeat(377));
        result.setArtworkUrl100("https://img/" + "a".repeat(255));
        result.setTrackViewUrl("https://music.apple.com/kr/song/" + "a".repeat(512));
        result.setCollectionViewUrl("https://music.apple.com/kr/album/" + "a".repeat(512));

        Song song = result.toSong();
        Album album = result.toAlbum();

        assertThat(song.getTitle()).isEqualTo("a".repeat(254));
        assertThat(song.getArtist()).isEqualTo("가".repeat(255));
        assertThat(song.getAlbum()).isEqualTo("앨".repeat(255));
        assertThat(song.getImageUrl()).isNull();
        assertThat(song.getStoreUrl()).isNull();
        assertThat(song.getStoreCountry()).isEqualTo("KR");
        assertThat(album.getTitle()).isEqualTo("앨".repeat(255));
        assertThat(album.getArtist()).isEqualTo("가".repeat(255));
        assertThat(album.getImageUrl()).isNull();
        assertThat(album.getStoreUrl()).isNull();
        assertThat(album.getStoreCountry()).isEqualTo("KR");
    }

    private ItunesResultDto album(String name, String releaseDate) {
        ItunesResultDto result = new ItunesResultDto();
        result.setWrapperType("collection");
        result.setCollectionId(44L);
        result.setCollectionName(name);
        result.setReleaseDate(releaseDate);
        return result;
    }
}
