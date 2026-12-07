package io.github.haengguk.wavespace.services;

import io.github.haengguk.wavespace.config.CacheConfig;
import io.github.haengguk.wavespace.dto.ItunesAlbumLookup;
import io.github.haengguk.wavespace.dto.ItunesResponseDto.ItunesResultDto;
import io.github.haengguk.wavespace.dto.PreviewTrackResponseDto;
import io.github.haengguk.wavespace.dto.SongResponseDto;
import org.springframework.cache.annotation.Cacheable;
import org.springframework.stereotype.Service;

import java.util.List;
import java.util.Objects;
import java.util.Optional;

// 리뷰 카드의 미리듣기 버튼이 누를 때 부르는 대표 곡 조회. 목록 응답마다 iTunes를 부르면 호출 제한에 걸려 버튼 단위로 분리
@Service
public class PreviewService {

    private final MusicSearchService musicSearchService;
    private final ItunesClient itunesClient;
    private final SongService songService;

    public PreviewService(MusicSearchService musicSearchService, ItunesClient itunesClient, SongService songService) {
        this.musicSearchService = musicSearchService;
        this.itunesClient = itunesClient;
        this.songService = songService;
    }

    @Cacheable(cacheNames = CacheConfig.ITUNES_PREVIEW, key = "'SONG:' + #itunesTrackId", unless = "#result == null")
    public Optional<PreviewTrackResponseDto> songPreview(Long itunesTrackId) {
        return trackPreview(itunesTrackId);
    }

    // 수록곡 순서대로 보고 미리듣기가 있는 첫 곡
    @Cacheable(cacheNames = CacheConfig.ITUNES_PREVIEW, key = "'ALBUM:' + #itunesCollectionId", unless = "#result == null")
    public Optional<PreviewTrackResponseDto> albumPreview(Long itunesCollectionId) {
        return musicSearchService.lookupAlbum(itunesCollectionId)
                .map(ItunesAlbumLookup::tracks)
                .flatMap(PreviewService::firstPlayable);
    }

    // 아티스트 화면 인기 곡 1위를 먼저 쓰고, 리뷰된 곡이 없거나 미리듣기가 없으면 iTunes 아티스트 검색의 첫 곡
    @Cacheable(cacheNames = CacheConfig.ITUNES_PREVIEW,
            key = "'ARTIST:' + #artistName.trim().toLowerCase() + '|' + #itunesArtistId", unless = "#result == null")
    public Optional<PreviewTrackResponseDto> artistPreview(String artistName, Long itunesArtistId) {
        Optional<PreviewTrackResponseDto> topTrack = songService.getTopTracksByArtist(artistName).stream()
                .filter(song -> sameArtist(song, artistName, itunesArtistId))
                .map(SongResponseDto::getItunesTrackId)
                .filter(Objects::nonNull)
                .findFirst()
                .flatMap(this::trackPreview);
        if (topTrack.isPresent()) {
            return topTrack;
        }
        List<ItunesResultDto> searched = itunesClient.search(artistName, "artist").stream()
                .filter(track -> itunesArtistId != null
                        ? itunesArtistId.equals(track.getArtistId())
                        : artistName.trim().equalsIgnoreCase(track.getArtistName()))
                .toList();
        return firstPlayable(searched);
    }

    private Optional<PreviewTrackResponseDto> trackPreview(Long itunesTrackId) {
        return musicSearchService.lookupTrack(itunesTrackId)
                .filter(track -> hasText(track.getPreviewUrl()))
                .map(PreviewTrackResponseDto::from);
    }

    // 인기 곡 목록은 이름 부분 일치라 다른 아티스트가 섞일 수 있어 ID, 없으면 이름 완전 일치로 거름
    private static boolean sameArtist(SongResponseDto song, String artistName, Long itunesArtistId) {
        if (itunesArtistId != null && song.getItunesArtistId() != null) {
            return itunesArtistId.equals(song.getItunesArtistId());
        }
        return artistName.trim().equalsIgnoreCase(song.getArtist());
    }

    // 뮤직비디오 미리듣기는 영상이라 곡 항목만
    private static Optional<PreviewTrackResponseDto> firstPlayable(List<ItunesResultDto> tracks) {
        return tracks.stream()
                .filter(SearchResultDuplicates::isSong)
                .filter(track -> hasText(track.getPreviewUrl()))
                .findFirst()
                .map(PreviewTrackResponseDto::from);
    }

    private static boolean hasText(String value) {
        return value != null && !value.isBlank();
    }
}
