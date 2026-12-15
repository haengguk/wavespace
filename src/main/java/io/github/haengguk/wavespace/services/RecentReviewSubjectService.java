package io.github.haengguk.wavespace.services;

import io.github.haengguk.wavespace.dto.RecentReviewSubjectResponseDto;
import io.github.haengguk.wavespace.models.Album;
import io.github.haengguk.wavespace.models.Artist;
import io.github.haengguk.wavespace.models.Song;
import io.github.haengguk.wavespace.repositories.AlbumRepository;
import io.github.haengguk.wavespace.repositories.ArtistRepository;
import io.github.haengguk.wavespace.repositories.ArtistReviewStats;
import io.github.haengguk.wavespace.repositories.ReviewRepository;
import io.github.haengguk.wavespace.repositories.SongRepository;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Pageable;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.List;
import java.util.Map;
import java.util.Objects;
import java.util.function.Function;
import java.util.stream.Collectors;

// 음악 찾기의 '최근 평가된' 목록. 여러 번 평가된 대상은 가장 최근 평가 하나로 보고, 본문 없는 별점 평가도 포함
@Service
@Transactional(readOnly = true)
public class RecentReviewSubjectService {

    private static final int MAX_SIZE = 24;

    private final ReviewRepository reviewRepository;
    private final SongRepository songRepository;
    private final AlbumRepository albumRepository;
    private final ArtistRepository artistRepository;
    private final ArtistMediaResolver artistMedia;

    public RecentReviewSubjectService(ReviewRepository reviewRepository, SongRepository songRepository,
            AlbumRepository albumRepository, ArtistRepository artistRepository, ArtistMediaResolver artistMedia) {
        this.reviewRepository = reviewRepository;
        this.songRepository = songRepository;
        this.albumRepository = albumRepository;
        this.artistRepository = artistRepository;
        this.artistMedia = artistMedia;
    }

    public List<RecentReviewSubjectResponseDto> getRecentSubjects(String type, int size) {
        Pageable limit = PageRequest.of(0, Math.min(Math.max(size, 1), MAX_SIZE));
        return switch (CatalogFilters.reviewSubjectType(type)) {
            case SONG -> songs(limit);
            case ALBUM -> albums(limit);
            case ARTIST -> artists(limit);
        };
    }

    private List<RecentReviewSubjectResponseDto> songs(Pageable limit) {
        List<Long> ids = reviewRepository.findRecentlyReviewedSongIds(limit);
        Map<Long, Song> songs = songRepository.findAllById(ids).stream()
                .collect(Collectors.toMap(Song::getId, Function.identity()));
        return ids.stream().map(songs::get).filter(Objects::nonNull).map(RecentReviewSubjectResponseDto::from).toList();
    }

    private List<RecentReviewSubjectResponseDto> albums(Pageable limit) {
        List<Long> ids = reviewRepository.findRecentlyReviewedAlbumIds(limit);
        Map<Long, Album> albums = albumRepository.findAllById(ids).stream()
                .collect(Collectors.toMap(Album::getId, Function.identity()));
        return ids.stream().map(albums::get).filter(Objects::nonNull).map(RecentReviewSubjectResponseDto::from).toList();
    }

    private List<RecentReviewSubjectResponseDto> artists(Pageable limit) {
        List<Long> ids = reviewRepository.findRecentlyReviewedArtistIds(limit);
        if (ids.isEmpty()) {
            return List.of();
        }
        Map<Long, Artist> artists = artistRepository.findAllById(ids).stream()
                .collect(Collectors.toMap(Artist::getId, Function.identity()));
        Map<Long, ArtistReviewStats> stats = reviewRepository.findStatsByArtistIds(ids).stream()
                .collect(Collectors.toMap(ArtistReviewStats::artistId, Function.identity()));
        return ids.stream().map(artists::get).filter(Objects::nonNull)
                .map(artist -> RecentReviewSubjectResponseDto.from(artist, artistMedia.image(artist),
                        stats.get(artist.getId())))
                .toList();
    }
}
