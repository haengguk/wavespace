package io.github.haengguk.wavespace.services;

import io.github.haengguk.wavespace.dto.ArtistSongResponseDto;
import io.github.haengguk.wavespace.dto.ArtistSongsResponseDto;
import io.github.haengguk.wavespace.dto.ItunesResponseDto.ItunesResultDto;
import io.github.haengguk.wavespace.exceptions.BusinessException;
import io.github.haengguk.wavespace.exceptions.ErrorCode;
import io.github.haengguk.wavespace.models.Artist;
import io.github.haengguk.wavespace.models.CatalogStatus;
import io.github.haengguk.wavespace.models.Song;
import io.github.haengguk.wavespace.repositories.ArtistRepository;
import io.github.haengguk.wavespace.repositories.SongRepository;
import org.springframework.stereotype.Service;

import java.util.Comparator;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.function.Function;
import java.util.stream.Collectors;

// 아티스트 인기 곡 전체. iTunes 대표곡 순서에 저장된 평점을 합치고, 목록에 없는 평가된 곡을 뒤에 붙임
@Service
public class ArtistSongService {

    private static final String KR_STORE = "KR";
    private static final String ARTIST_WRAPPER = "artist";
    private static final int POPULAR_LIMIT = 100;

    private static final Comparator<Song> BEST_RATED_FIRST = Comparator
            .comparingDouble(Song::getAverageRating).reversed()
            .thenComparing(Comparator.comparingInt(Song::getReviewCount).reversed())
            .thenComparing(Song::getId, Comparator.nullsLast(Comparator.naturalOrder()));

    private final ItunesClient itunesClient;
    private final SongRepository songRepository;
    private final ArtistRepository artistRepository;

    public ArtistSongService(ItunesClient itunesClient, SongRepository songRepository,
            ArtistRepository artistRepository) {
        this.itunesClient = itunesClient;
        this.songRepository = songRepository;
        this.artistRepository = artistRepository;
    }

    public ArtistSongsResponseDto getSongs(Long itunesArtistId) {
        return songs(itunesArtistId, POPULAR_LIMIT);
    }

    // 제목으로 곡을 찾는 곳(세트리스트)을 위해 iTunes가 준 곡 모두
    public List<ArtistSongResponseDto> getAllSongs(Long itunesArtistId) {
        return songs(itunesArtistId, Integer.MAX_VALUE).songs();
    }

    // iTunes가 실패해도 저장된 곡이 있으면 그 곡만으로 화면을 채움
    private ArtistSongsResponseDto songs(Long itunesArtistId, int limit) {
        List<Song> stored = songRepository
                .findByItunesArtistIdInAndCatalogStatus(List.of(itunesArtistId), CatalogStatus.ACTIVE);
        List<ItunesResultDto> results;
        try {
            results = lookup(itunesArtistId);
        } catch (BusinessException e) {
            if (stored.isEmpty()) {
                throw e;
            }
            return new ArtistSongsResponseDto(itunesArtistId, artistName(itunesArtistId, List.of(), stored),
                    SongDuplicates.representatives(stored).stream().map(ArtistSongResponseDto::from).toList(), true);
        }

        String artistName = artistName(itunesArtistId, results, stored);
        List<ItunesResultDto> tracks = results.stream()
                .filter(result -> result.getTrackId() != null)
                .limit(limit)
                .filter(result -> isCredited(result, itunesArtistId, artistName))
                .map(ItunesResultDto::copy)
                .toList();
        return new ArtistSongsResponseDto(itunesArtistId, artistName, merge(tracks, stored), false);
    }

    // KR 스토어 응답은 대표곡 순이 아니라서 기본 스토어에 곡이 없을 때만 사용
    private List<ItunesResultDto> lookup(Long itunesArtistId) {
        List<ItunesResultDto> results = itunesClient.lookupArtistSongs(itunesArtistId, null);
        boolean hasTrack = results.stream().anyMatch(result -> result.getTrackId() != null);
        return hasTrack ? results : itunesClient.lookupArtistSongs(itunesArtistId, KR_STORE);
    }

    private List<ArtistSongResponseDto> merge(List<ItunesResultDto> tracks, List<Song> stored) {
        Map<Long, Song> songsByTrackId = songRepository
                .findByItunesTrackIdIn(tracks.stream().map(ItunesResultDto::getTrackId).toList()).stream()
                .collect(Collectors.toMap(Song::getItunesTrackId, Function.identity()));
        for (ItunesResultDto track : tracks) {
            Song song = songsByTrackId.get(track.getTrackId());
            if (song != null) {
                track.setReviewCount(song.getReviewCount());
                track.setAverageRating(song.getAverageRating());
            }
        }

        Map<String, ArtistSongResponseDto> byKey = new LinkedHashMap<>();
        for (ItunesResultDto track : SearchResultDuplicates.representatives(tracks)) {
            byKey.put(SearchResultDuplicates.keyOf(track),
                    ArtistSongResponseDto.of(track, songsByTrackId.get(track.getTrackId())));
        }
        // 같은 곡의 다른 판에 평가가 더 많으면 자리는 그대로 두고 그 판으로 교체
        stored.stream()
                .filter(song -> song.getReviewCount() > 0)
                .sorted(BEST_RATED_FIRST)
                .forEach(song -> byKey.merge(
                        SearchResultDuplicates.keyOf(song.getTitle(), song.getArtist(), song.getItunesTrackId()),
                        ArtistSongResponseDto.from(song),
                        (current, other) -> other.reviewCount() > current.reviewCount() ? other : current));
        return List.copyOf(byKey.values());
    }

    // 조회 결과에는 제목에만 이름이 있는 남의 곡(피처링)도 섞여 옴. 이 아티스트 이름으로 낸 곡과 공동 명의 곡만 남김
    private static boolean isCredited(ItunesResultDto track, Long itunesArtistId, String artistName) {
        return itunesArtistId.equals(track.getArtistId())
                || SongDuplicates.isArtistIncluded(track.getArtistName(), artistName);
    }

    private String artistName(Long itunesArtistId, List<ItunesResultDto> results, List<Song> stored) {
        return artistRepository.findByItunesArtistId(itunesArtistId).map(Artist::getName)
                .or(() -> results.stream()
                        .filter(result -> ARTIST_WRAPPER.equals(result.getWrapperType()))
                        .map(ItunesResultDto::getArtistName)
                        .findFirst())
                .or(() -> stored.stream().map(Song::getArtist).findFirst())
                .orElseThrow(() -> new BusinessException(ErrorCode.NOT_FOUND, "아티스트를 찾을 수 없습니다."));
    }
}
