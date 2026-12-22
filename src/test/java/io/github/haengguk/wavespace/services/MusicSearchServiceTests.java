package io.github.haengguk.wavespace.services;

import io.github.haengguk.wavespace.dto.ArtistImageDto;
import io.github.haengguk.wavespace.dto.ArtistPhotoResponseDto;
import io.github.haengguk.wavespace.dto.ArtistSearchResponseDto;
import io.github.haengguk.wavespace.dto.ItunesResponseDto.ItunesResultDto;
import io.github.haengguk.wavespace.dto.MusicRatingsResponseDto;
import io.github.haengguk.wavespace.dto.MusicRatingsResponseDto.Rating;
import io.github.haengguk.wavespace.exceptions.BusinessException;
import io.github.haengguk.wavespace.models.Album;
import io.github.haengguk.wavespace.models.Artist;
import io.github.haengguk.wavespace.models.Song;
import io.github.haengguk.wavespace.repositories.AlbumRepository;
import io.github.haengguk.wavespace.repositories.ArtistRepository;
import io.github.haengguk.wavespace.repositories.SongRepository;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.InjectMocks;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;

import java.util.List;
import java.util.Optional;
import java.util.stream.LongStream;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.verifyNoInteractions;
import static org.mockito.Mockito.when;

@ExtendWith(MockitoExtension.class)
class MusicSearchServiceTests {

    @Mock
    private ItunesClient itunesClient;
    @Mock
    private SongRepository songRepository;
    @Mock
    private AlbumRepository albumRepository;
    @Mock
    private ArtistRepository artistRepository;
    @Mock
    private ArtistMediaResolver artistMedia;
    @InjectMocks
    private MusicSearchService musicSearchService;

    @Test
    void 내부_통계는_캐시된_검색_결과를_바꾸지_않고_복사본에만_채운다() {
        ItunesResultDto cached = result(11L, "2020-01-01");
        Song stored = new Song();
        stored.setItunesTrackId(11L);
        stored.applyReviewStats(3, 4.5);
        when(itunesClient.search("oasis", "song")).thenReturn(List.of(cached));
        when(songRepository.findByItunesTrackIdIn(List.of(11L))).thenReturn(List.of(stored));

        List<ItunesResultDto> results = musicSearchService.searchMusic("oasis", "song");

        assertThat(results.get(0).getReviewCount()).isEqualTo(3);
        assertThat(results.get(0).getAverageRating()).isEqualTo(4.5);
        assertThat(cached.getReviewCount()).isZero();
        assertThat(cached.getAverageRating()).isZero();
    }

    @Test
    void 앨범_검색은_저장된_앨범의_통계를_복사본에만_채운다() {
        ItunesResultDto cached = new ItunesResultDto();
        cached.setCollectionId(50L);
        Album stored = new Album();
        stored.setItunesCollectionId(50L);
        stored.applyReviewStats(2, 3.5);
        when(itunesClient.searchAlbums("kid a")).thenReturn(List.of(cached));
        when(albumRepository.findByItunesCollectionIdIn(List.of(50L))).thenReturn(List.of(stored));

        List<ItunesResultDto> results = musicSearchService.searchMusic("kid a", "album");

        assertThat(results.get(0).getReviewCount()).isEqualTo(2);
        assertThat(results.get(0).getAverageRating()).isEqualTo(3.5);
        assertThat(cached.getReviewCount()).isZero();
    }

    @Test
    void 아티스트_이름_검색은_iTunes_순서대로_이름과_ID만_돌려주고_ID가_없는_항목은_뺀다() {
        ItunesResultDto beenzino = new ItunesResultDto();
        beenzino.setArtistId(526024054L);
        beenzino.setArtistName("Beenzino");
        ItunesResultDto unknown = new ItunesResultDto();
        unknown.setArtistName("ID 없음");
        when(itunesClient.searchArtists("빈지노")).thenReturn(List.of(beenzino, unknown));

        assertThat(musicSearchService.searchArtists("빈지노"))
                .containsExactly(new ArtistSearchResponseDto("Beenzino", 526024054L));
        assertThat(musicSearchService.searchArtists(" ")).isEmpty();
    }

    @Test
    void 리뷰_통계는_리뷰가_있는_곡과_앨범만_iTunes_번호로_돌려준다() {
        Song rated = new Song();
        rated.setItunesTrackId(11L);
        rated.applyReviewStats(3, 4.5);
        Song unrated = new Song();
        unrated.setItunesTrackId(12L);
        Album album = new Album();
        album.setItunesCollectionId(50L);
        album.applyReviewStats(2, 3.5);
        when(songRepository.findByItunesTrackIdIn(List.of(11L, 12L))).thenReturn(List.of(rated, unrated));
        when(albumRepository.findByItunesCollectionIdIn(List.of(50L))).thenReturn(List.of(album));

        assertThat(musicSearchService.getRatings(List.of(11L, 12L), List.of(50L))).isEqualTo(
                new MusicRatingsResponseDto(List.of(new Rating(11L, 3, 4.5)), List.of(new Rating(50L, 2, 3.5))));
    }

    @Test
    void 리뷰_통계는_한_번에_100개까지만_받고_번호가_없으면_조회하지_않는다() {
        List<Long> tooMany = LongStream.rangeClosed(1, 101).boxed().toList();

        assertThatThrownBy(() -> musicSearchService.getRatings(tooMany, List.of())).isInstanceOf(BusinessException.class);
        assertThatThrownBy(() -> musicSearchService.getRatings(List.of(), tooMany)).isInstanceOf(BusinessException.class);
        assertThat(musicSearchService.getRatings(List.of(), List.of()))
                .isEqualTo(new MusicRatingsResponseDto(List.of(), List.of()));
        verifyNoInteractions(songRepository, albumRepository);
    }

    @Test
    void 아티스트_사진은_저장된_사진이_있는_아티스트만_돌려주고_iTunes에_묻지_않는다() {
        Artist beenzino = new Artist(331767820L, "Beenzino");
        Artist noPhoto = new Artist(2L, "사진 없음");
        ArtistImageDto image = ArtistImageDto.fanart("https://assets.fanart.tv/fanart/a.jpg");
        when(artistRepository.findByItunesArtistIdIn(List.of(331767820L, 2L, 3L)))
                .thenReturn(List.of(beenzino, noPhoto));
        when(artistMedia.image(beenzino)).thenReturn(image);
        when(artistMedia.image(noPhoto)).thenReturn(null);

        assertThat(musicSearchService.getArtistPhotos(List.of(331767820L, 2L, 3L)))
                .containsExactly(new ArtistPhotoResponseDto(331767820L, image));
        verifyNoInteractions(itunesClient);
    }

    @Test
    void 아티스트_사진은_한_번에_100명까지만_받고_번호가_없으면_조회하지_않는다() {
        List<Long> tooMany = LongStream.rangeClosed(1, 101).boxed().toList();

        assertThatThrownBy(() -> musicSearchService.getArtistPhotos(tooMany)).isInstanceOf(BusinessException.class);
        assertThat(musicSearchService.getArtistPhotos(List.of())).isEmpty();
        verifyNoInteractions(artistRepository);
    }

    @Test
    void 앨범은_발매일_최신순으로_정렬하고_캐시된_목록은_바꾸지_않는다() {
        ItunesResultDto old = album(1L, "Oasis", "2001-01-01");
        ItunesResultDto recent = album(2L, "Oasis", "2022-01-01");
        ItunesResultDto unknown = album(3L, "Oasis", null);
        List<ItunesResultDto> cached = List.of(old, recent, unknown);
        when(itunesClient.lookupArtistAlbums(512633L, null)).thenReturn(cached);

        List<ItunesResultDto> albums = musicSearchService.getArtistAlbums("oasis", 512633L);

        assertThat(albums).extracting(ItunesResultDto::getCollectionId).containsExactly(2L, 1L, 3L);
        assertThat(cached).containsExactly(old, recent, unknown);
        verify(itunesClient, never()).searchAlbums(anyString());
    }

    @Test
    void 아티스트_ID로_기본_스토어에_앨범이_없으면_KR_스토어로_보완한다() {
        ItunesResultDto korean = album(9L, "새 가수", "2024-05-01");
        when(itunesClient.lookupArtistAlbums(77L, null)).thenReturn(List.of());
        when(itunesClient.lookupArtistAlbums(77L, "KR")).thenReturn(List.of(korean));

        assertThat(musicSearchService.getArtistAlbums("새 가수", 77L))
                .extracting(ItunesResultDto::getCollectionId).containsExactly(9L);
        verify(itunesClient, never()).searchAlbums(anyString());
    }

    @Test
    void 원본이_있는_앨범의_클린_판은_빼고_클린_판만_있으면_남긴다() {
        ItunesResultDto explicit = album(1L, "John Mayer", "2021-07-16");
        explicit.setCollectionName("Sob Rock");
        explicit.setCollectionExplicitness("explicit");
        ItunesResultDto cleaned = album(2L, "John Mayer", "2021-07-16");
        cleaned.setCollectionName("Sob Rock");
        cleaned.setCollectionExplicitness("cleaned");
        ItunesResultDto cleanOnly = album(3L, "John Mayer", "2009-11-17");
        cleanOnly.setCollectionName("Battle Studies");
        cleanOnly.setCollectionExplicitness("cleaned");
        when(itunesClient.lookupArtistAlbums(472054L, null)).thenReturn(List.of(explicit, cleaned, cleanOnly));

        assertThat(musicSearchService.getArtistAlbums("John Mayer", 472054L))
                .extracting(ItunesResultDto::getCollectionId).containsExactly(1L, 3L);
    }

    @Test
    void 아티스트_ID를_모르면_이름_검색에서_아티스트_이름이_같은_앨범만_남긴다() {
        ItunesResultDto own = album(1L, "Oasis", "1997-08-21");
        ItunesResultDto sameTitle = album(2L, "J Balvin & Bad Bunny", "2019-06-28");
        sameTitle.setCollectionName("OASIS");
        when(itunesClient.searchAlbums("oasis")).thenReturn(List.of(sameTitle, own));

        assertThat(musicSearchService.getArtistAlbums(" oasis ", null))
                .extracting(ItunesResultDto::getCollectionId).containsExactly(1L);
    }

    @Test
    void 아티스트_ID로_어느_스토어에서도_못_찾으면_이름_검색으로_대신한다() {
        when(itunesClient.lookupArtistAlbums(5L, null)).thenReturn(List.of());
        when(itunesClient.lookupArtistAlbums(5L, "KR")).thenReturn(List.of());
        when(itunesClient.searchAlbums("oasis")).thenReturn(List.of(album(1L, "Oasis", "1997-08-21")));

        assertThat(musicSearchService.getArtistAlbums("oasis", 5L))
                .extracting(ItunesResultDto::getCollectionId).containsExactly(1L);
    }

    @Test
    void 곡_조회는_뮤직비디오를_곡으로_돌려주지_않는다() {
        ItunesResultDto video = result(7L, "2017-05-02");
        video.setKind("music-video");
        ItunesResultDto song = result(8L, "2017-04-27");
        song.setKind("song");
        when(itunesClient.lookup(7L)).thenReturn(Optional.of(video));
        when(itunesClient.lookup(8L)).thenReturn(Optional.of(song));

        assertThat(musicSearchService.lookupTrack(7L)).isEmpty();
        assertThat(musicSearchService.lookupTrack(8L)).contains(song);
    }

    @Test
    void 곡_검색은_같은_곡의_다른_수록판을_하나로_묶는다() {
        ItunesResultDto album = result(1L, "2017-04-27");
        album.setTrackName("Thunder");
        album.setArtistName("Imagine Dragons");
        album.setCollectionName("Evolve");
        ItunesResultDto compilation = result(2L, "2017-04-27");
        compilation.setTrackName("Thunder");
        compilation.setArtistName("Imagine Dragons");
        compilation.setCollectionName("2018 Award Nominees");
        compilation.setCollectionArtistName("Various Artists");
        when(itunesClient.search("thunder", "song")).thenReturn(List.of(compilation, album));
        when(songRepository.findByItunesTrackIdIn(List.of(2L, 1L))).thenReturn(List.of());

        assertThat(musicSearchService.searchMusic("thunder", "song"))
                .extracting(ItunesResultDto::getTrackId).containsExactly(1L);
    }

    @Test
    void 빈_검색어는_외부_호출_없이_빈_목록을_돌려준다() {
        assertThat(musicSearchService.searchMusic("  ", "song")).isEmpty();
        assertThat(musicSearchService.getArtistAlbums(null, null)).isEmpty();
    }

    private ItunesResultDto album(Long collectionId, String artistName, String releaseDate) {
        ItunesResultDto album = new ItunesResultDto();
        album.setWrapperType("collection");
        album.setCollectionId(collectionId);
        album.setArtistName(artistName);
        album.setReleaseDate(releaseDate);
        return album;
    }

    private ItunesResultDto result(Long trackId, String releaseDate) {
        ItunesResultDto result = new ItunesResultDto();
        result.setTrackId(trackId);
        result.setReleaseDate(releaseDate);
        return result;
    }
}
