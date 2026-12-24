package io.github.haengguk.wavespace.support;

import io.github.haengguk.wavespace.dto.ItunesAlbumLookup;
import io.github.haengguk.wavespace.dto.ItunesResponseDto.ItunesResultDto;
import io.github.haengguk.wavespace.services.MusicSearchService;

import java.util.ArrayList;
import java.util.List;
import java.util.Optional;

import static org.mockito.ArgumentMatchers.anyLong;
import static org.mockito.Mockito.when;

public final class ItunesLookupStub {

    private ItunesLookupStub() {
    }

    // 어떤 곡 ID로 조회해도 해당 ID를 가진 곡을 돌려주는 가짜 iTunes 조회.
    public static void stubAnyTrack(MusicSearchService musicSearchService) {
        when(musicSearchService.lookupTrack(anyLong())).thenAnswer(invocation -> {
            Long trackId = invocation.getArgument(0);
            ItunesResultDto result = new ItunesResultDto();
            result.setTrackId(trackId);
            result.setTrackName("Test Song " + trackId);
            result.setArtistName("Test Artist");
            result.setCollectionName("Test Album");
            result.setArtistId(777L);
            result.setCollectionId(888L);
            result.setTrackViewUrl("https://music.apple.com/kr/album/test/888?i=" + trackId);
            result.setPrimaryGenreName("Pop");
            result.setReleaseDate("2020-05-01T07:00:00Z");
            result.setTrackTimeMillis(215_000L);
            return Optional.of(result);
        });
    }

    // 나라마다 번호만 다르게 등록된 같은 곡. 제목과 길이, 아티스트 번호가 같음
    public static void stubSameSong(MusicSearchService musicSearchService, long artistId, long... trackIds) {
        for (long trackId : trackIds) {
            ItunesResultDto result = new ItunesResultDto();
            result.setTrackId(trackId);
            result.setTrackName("Heavy Serenade");
            result.setArtistName("NMIXX");
            result.setArtistId(artistId);
            result.setPrimaryGenreName("K-Pop");
            result.setReleaseDate("2026-05-01T07:00:00Z");
            result.setTrackTimeMillis(180_000L);
            when(musicSearchService.lookupTrack(trackId)).thenReturn(Optional.of(result));
        }
    }

    // 어떤 앨범 ID로 조회해도 수록곡 3개짜리 앨범을 돌려주는 가짜 iTunes 조회. 곡 ID는 앨범 ID * 100 + 번호
    public static void stubAnyAlbum(MusicSearchService musicSearchService) {
        when(musicSearchService.lookupAlbum(anyLong()))
                .thenAnswer(invocation -> Optional.of(album(invocation.getArgument(0), 3)));
    }

    public static ItunesAlbumLookup album(Long collectionId, int trackCount) {
        ItunesResultDto album = new ItunesResultDto();
        album.setWrapperType("collection");
        album.setCollectionId(collectionId);
        album.setCollectionName("Test Album " + collectionId);
        album.setArtistName("Test Artist");
        album.setArtistId(777L);
        album.setArtworkUrl100("https://is1-ssl.mzstatic.com/image/thumb/test/100x100bb.jpg");
        album.setCollectionViewUrl("https://music.apple.com/kr/album/test/" + collectionId);
        album.setPrimaryGenreName("Pop");
        album.setReleaseDate("2021-03-04T08:00:00Z");
        album.setTrackCount(trackCount);

        List<ItunesResultDto> tracks = new ArrayList<>();
        for (int number = 1; number <= trackCount; number++) {
            ItunesResultDto track = new ItunesResultDto();
            track.setWrapperType("track");
            track.setTrackId(collectionId * 100 + number);
            track.setCollectionId(collectionId);
            track.setTrackName("Album Track " + number);
            track.setArtistName("Test Artist");
            track.setTrackNumber(number);
            track.setDiscNumber(1);
            track.setTrackTimeMillis(180_000L + number);
            // 미리듣기가 없는 곡도 섞이도록 2번 트랙만 비움
            if (number != 2) {
                track.setPreviewUrl("https://audio-ssl.itunes.apple.com/test/" + collectionId + "/" + number + ".m4a");
            }
            tracks.add(track);
        }
        return new ItunesAlbumLookup(album, tracks);
    }
}
