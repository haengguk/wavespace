package io.github.haengguk.wavespace.services;

import io.github.haengguk.wavespace.dto.ItunesResponseDto.ItunesResultDto;
import org.junit.jupiter.api.Test;

import java.util.List;

import static org.assertj.core.api.Assertions.assertThat;

class SearchResultDuplicatesTests {

    @Test
    void 수록_앨범만_다른_같은_곡은_정규_앨범_하나만_남기고_컴필레이션은_뺀다() {
        ItunesResultDto compilation = track(1L, "Thunder", "Imagine Dragons", "Best Of 2017");
        compilation.setCollectionArtistName("Various Artists");
        ItunesResultDto single = track(2L, "Thunder", "Imagine Dragons", "Thunder - Single");
        ItunesResultDto album = track(3L, "Thunder", "Imagine Dragons", "Evolve");

        assertThat(SearchResultDuplicates.representatives(List.of(compilation, single, album)))
                .extracting(ItunesResultDto::getTrackId).containsExactly(3L);
    }

    @Test
    void 라이브_어쿠스틱_리믹스는_다른_곡으로_남긴다() {
        List<ItunesResultDto> results = List.of(
                track(1L, "Thunder", "Imagine Dragons", "Evolve"),
                track(2L, "Thunder (Live in Vegas)", "Imagine Dragons", "Imagine Dragons Live in Vegas"),
                track(3L, "Thunder (Live) [Acoustic]", "Imagine Dragons", "Live at AllSaints Studios - EP"),
                track(4L, "Thunder (Official Remix)", "Imagine Dragons", "Thunder (Official Remix) - Single"));

        assertThat(SearchResultDuplicates.representatives(results))
                .extracting(ItunesResultDto::getTrackId).containsExactly(1L, 2L, 3L, 4L);
    }

    @Test
    void 리마스터_싱글_버전_표기가_붙은_곡은_원곡과_따로_남긴다() {
        List<ItunesResultDto> results = List.of(
                track(1L, "Wonderwall", "Oasis", "(What's the Story) Morning Glory?"),
                track(2L, "Wonderwall (Remastered)", "Oasis", "(What's the Story) Morning Glory? [Remastered]"),
                track(3L, "Wonderwall - 2014 Remaster", "Oasis", "Time Flies"),
                track(4L, "Wonderwall (Single Version)", "Oasis", "Wonderwall - Single"));

        assertThat(SearchResultDuplicates.representatives(results))
                .extracting(ItunesResultDto::getTrackId).containsExactly(1L, 2L, 3L, 4L);
    }

    @Test
    void 대소문자_공백_기호만_다른_제목은_같은_곡으로_본다() {
        assertThat(SearchResultDuplicates.titleKey("  THUNDER ")).isEqualTo("thunder");
        assertThat(SearchResultDuplicates.titleKey("Don't Stop")).isEqualTo(SearchResultDuplicates.titleKey("Dont  Stop"));
        assertThat(SearchResultDuplicates.titleKey("ＴＨＵＮＤＥＲ")).isEqualTo("thunder");
    }

    @Test
    void 리뷰가_달린_버전을_대표로_두고_그룹은_처음_나온_자리에_둔다() {
        ItunesResultDto album = track(1L, "Thunder", "Imagine Dragons", "Evolve");
        ItunesResultDto other = track(2L, "Believer", "Imagine Dragons", "Evolve");
        ItunesResultDto reviewed = track(3L, "Thunder", "Imagine Dragons", "Best Of 2017");
        reviewed.setCollectionArtistName("Various Artists");
        reviewed.setReviewCount(4);

        assertThat(SearchResultDuplicates.representatives(List.of(album, other, reviewed)))
                .extracting(ItunesResultDto::getTrackId).containsExactly(3L, 2L);
    }

    @Test
    void 뮤직비디오는_빼고_클린_버전보다_원곡을_고른다() {
        ItunesResultDto video = track(1L, "Thunder", "Imagine Dragons", null);
        video.setKind("music-video");
        ItunesResultDto clean = track(2L, "Song", "Artist", "Album");
        clean.setTrackExplicitness("cleaned");
        ItunesResultDto explicit = track(3L, "Song", "Artist", "Album");
        explicit.setTrackExplicitness("explicit");

        assertThat(SearchResultDuplicates.representatives(List.of(video, clean, explicit)))
                .extracting(ItunesResultDto::getTrackId).containsExactly(3L);
    }

    @Test
    void 아티스트가_다르거나_제목이_없으면_묶지_않는다() {
        ItunesResultDto original = track(1L, "Believer", "Imagine Dragons", "Evolve");
        ItunesResultDto cover = track(2L, "Believer", "Someone Else", "Covers");
        ItunesResultDto untitledA = track(3L, null, "Artist", "Album");
        ItunesResultDto untitledB = track(4L, "", "Artist", "Album");

        assertThat(SearchResultDuplicates.representatives(List.of(original, cover, untitledA, untitledB)))
                .hasSize(4);
    }

    private static ItunesResultDto track(Long trackId, String title, String artist, String collection) {
        ItunesResultDto result = new ItunesResultDto();
        result.setKind("song");
        result.setTrackId(trackId);
        result.setTrackName(title);
        result.setArtistName(artist);
        result.setCollectionName(collection);
        return result;
    }
}
