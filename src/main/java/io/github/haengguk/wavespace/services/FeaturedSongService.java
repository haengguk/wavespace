package io.github.haengguk.wavespace.services;

import io.github.haengguk.wavespace.dto.FeaturedSongsResponseDto;
import io.github.haengguk.wavespace.dto.FeaturedSongsResponseDto.Kind;
import io.github.haengguk.wavespace.dto.SongResponseDto;
import io.github.haengguk.wavespace.models.CatalogStatus;
import io.github.haengguk.wavespace.models.Song;
import io.github.haengguk.wavespace.repositories.SongRepository;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Sort;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.Clock;
import java.time.LocalDate;
import java.util.List;
import java.util.Map;
import java.util.Objects;
import java.util.function.Function;
import java.util.stream.Collectors;

// 홈·커뮤니티·리뷰·검색 창에 공통으로 보이는 곡 한 줄. 회원 평가가 모이기 전에는 추천 곡, 모이면 인기 곡
@Service
@Transactional(readOnly = true)
public class FeaturedSongService {

    // 화면마다 다른 종류가 나오지 않도록 요청한 개수와 무관하게 홈 한 줄(6곡)이 찰 때 인기 곡으로 전환
    static final int MIN_POPULAR_SONGS = 6;
    static final int MAX_SIZE = 12;

    private static final Sort MOST_RATED = Sort.by(Sort.Direction.DESC, "reviewCount", "averageRating", "id");

    private final SongRepository songRepository;
    private final Clock clock;

    public FeaturedSongService(SongRepository songRepository, Clock clock) {
        this.songRepository = songRepository;
        this.clock = clock;
    }

    public FeaturedSongsResponseDto getFeaturedSongs(int requestedSize) {
        int size = Math.min(Math.max(requestedSize, 1), MAX_SIZE);
        List<Song> popular = songRepository.findByReviewCountGreaterThanEqualAndCatalogStatus(
                SongRepository.MIN_POPULAR_RATINGS, CatalogStatus.ACTIVE, PageRequest.of(0, MAX_SIZE, MOST_RATED));
        return popular.size() >= MIN_POPULAR_SONGS
                ? response(Kind.POPULAR, popular, size)
                : response(Kind.RECOMMENDED, recommendedToday(), size);
    }

    private List<Song> recommendedToday() {
        List<Long> trackIds = RecommendedSongs.trackIdsOn(LocalDate.now(clock));
        Map<Long, Song> songs = songRepository.findByItunesTrackIdIn(trackIds).stream()
                .filter(Song::isActive)
                .collect(Collectors.toMap(Song::getItunesTrackId, Function.identity()));
        return trackIds.stream().map(songs::get).filter(Objects::nonNull).toList();
    }

    private FeaturedSongsResponseDto response(Kind kind, List<Song> songs, int size) {
        return new FeaturedSongsResponseDto(kind, songs.stream().limit(size).map(SongResponseDto::from).toList());
    }
}
