package io.github.haengguk.wavespace.services;

import io.github.haengguk.wavespace.config.CacheConfig;
import io.github.haengguk.wavespace.config.RankingProperties;
import io.github.haengguk.wavespace.dto.ArtistImageDto;
import io.github.haengguk.wavespace.dto.RankingItemResponseDto;
import io.github.haengguk.wavespace.models.Album;
import io.github.haengguk.wavespace.models.Artist;
import io.github.haengguk.wavespace.models.PreferredGenre;
import io.github.haengguk.wavespace.models.RankingSort;
import io.github.haengguk.wavespace.models.ReviewSubjectType;
import io.github.haengguk.wavespace.models.Song;
import io.github.haengguk.wavespace.repositories.AlbumRepository;
import io.github.haengguk.wavespace.repositories.ArtistRepository;
import io.github.haengguk.wavespace.repositories.RankingRepository;
import io.github.haengguk.wavespace.repositories.RankingRepository.RankedTarget;
import io.github.haengguk.wavespace.repositories.RankingRepository.RankingAggregate;
import io.github.haengguk.wavespace.repositories.RankingRepository.RankingFilter;
import io.github.haengguk.wavespace.repositories.RankingRepository.RankingOrder;
import io.github.haengguk.wavespace.repositories.SongRepository;
import io.github.haengguk.wavespace.repositories.SongRepository.ArtistGenreCount;
import org.springframework.cache.annotation.Cacheable;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.Clock;
import java.time.LocalDateTime;
import java.util.ArrayList;
import java.util.Collection;
import java.util.Collections;
import java.util.Comparator;
import java.util.HashMap;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.TreeMap;
import java.util.function.Function;
import java.util.stream.Collectors;

// 캐시가 프록시로 동작하므로 RankingService 안에서 부르지 않고 별도 빈으로 분리
@Service
public class RankingCalculator {

    static final int MAX_RANK = 100;
    // 같은 곡의 다른 판이 묶이면서 줄어드는 만큼을 감안해 곡만 후보를 넉넉히 읽음
    private static final int SONG_CANDIDATE_LIMIT = MAX_RANK * 3;

    // '이번 주'의 기간. 캐시 유지 시간(10분)만큼 기준 시각이 늦어질 수 있음
    private static final int WEEK_DAYS = 7;
    // 평가 수 정렬은 보정이 없으니 한 번이라도 평가된 대상은 모두 후보
    private static final int COUNT_MIN_RATINGS = 1;

    // 대표 곡이 다른 판보다 점수가 낮을 수 있어 묶은 뒤 같은 기준으로 다시 정렬. RankingRepository의 ORDER BY와 같은 순서
    private static final Comparator<RankedTarget> SCORE_ORDER = Comparator
            .comparingDouble(RankedTarget::score).reversed()
            .thenComparing(Comparator.comparingLong(RankedTarget::ratingCount).reversed())
            .thenComparingLong(RankedTarget::targetId);

    private static final Comparator<RankedTarget> COUNT_ORDER = Comparator
            .comparingLong(RankedTarget::ratingCount).reversed()
            .thenComparing(Comparator.comparingDouble(RankedTarget::average).reversed())
            .thenComparingLong(RankedTarget::targetId);

    // 같은 곡 묶음의 대표는 SongDuplicates와 같은 기준(평가 수, 평균, 먼저 저장된 곡)
    private static final Comparator<RankedTarget> REPRESENTATIVE_FIRST = Comparator
            .comparingLong(RankedTarget::ratingCount).reversed()
            .thenComparing(Comparator.comparingDouble(RankedTarget::average).reversed())
            .thenComparingLong(RankedTarget::targetId);

    private final RankingRepository rankingRepository;
    private final SongRepository songRepository;
    private final AlbumRepository albumRepository;
    private final ArtistRepository artistRepository;
    private final RankingProperties properties;
    private final Clock clock;
    private final ArtistMediaResolver artistMedia;

    public RankingCalculator(RankingRepository rankingRepository, SongRepository songRepository,
            AlbumRepository albumRepository, ArtistRepository artistRepository, RankingProperties properties,
            Clock clock, ArtistMediaResolver artistMedia) {
        this.rankingRepository = rankingRepository;
        this.songRepository = songRepository;
        this.albumRepository = albumRepository;
        this.artistRepository = artistRepository;
        this.properties = properties;
        this.clock = clock;
        this.artistMedia = artistMedia;
    }

    int minRatings(RankingSort sort) {
        return sort == RankingSort.RATING ? properties.minRatings() : COUNT_MIN_RATINGS;
    }

    @Cacheable(cacheNames = CacheConfig.RANKINGS, key = "#condition")
    @Transactional(readOnly = true)
    public RankingSnapshot calculate(RankingCondition condition) {
        List<String> genreNames = CatalogFilters.itunesGenreNames(condition.genre());
        RankingFilter filter = new RankingFilter(condition.yearFrom(), condition.yearTo(), genreNames);
        boolean song = condition.type() == ReviewSubjectType.SONG;
        RankingSort sort = condition.sort();
        RankingOrder order = sort == RankingSort.RATING ? RankingOrder.SCORE : RankingOrder.COUNT;
        LocalDateTime since = sort == RankingSort.WEEK ? LocalDateTime.now(clock).minusDays(WEEK_DAYS) : null;
        RankingAggregate aggregate = rankingRepository.aggregate(condition.type(), filter, order, since,
                minRatings(sort), properties.priorWeight(), song ? SONG_CANDIDATE_LIMIT : MAX_RANK);

        List<RankingItemResponseDto> items = switch (condition.type()) {
            case SONG -> songItems(aggregate.targets(), order == RankingOrder.SCORE ? SCORE_ORDER : COUNT_ORDER);
            case ALBUM -> albumItems(aggregate.targets());
            case ARTIST -> artistItems(aggregate.targets());
        };
        return new RankingSnapshot(items, Math.round(aggregate.globalAverage() * 100.0) / 100.0);
    }

    private List<RankingItemResponseDto> albumItems(List<RankedTarget> targets) {
        Map<Long, Album> albums = albumRepository.findAllById(targets.stream().map(RankedTarget::targetId).toList())
                .stream()
                .collect(Collectors.toMap(Album::getId, Function.identity()));
        List<RankingItemResponseDto> items = new ArrayList<>();
        for (RankedTarget target : targets) {
            Album album = albums.get(target.targetId());
            if (album == null) {
                continue;
            }
            items.add(item(items.size() + 1, ReviewSubjectType.ALBUM, album.getItunesCollectionId(), album.getTitle(),
                    album.getArtist(), album.visibleImageUrl(), null, null, PreferredGenre.labelOf(album.getGenre()),
                    album.getReleaseYear(), null, target));
        }
        return List.copyOf(items);
    }

    // 커버 대신 아티스트 사진. 크레딧은 화면이 사진 툴팁과 아티스트 화면 링크로 표기
    private List<RankingItemResponseDto> artistItems(List<RankedTarget> targets) {
        Map<Long, Artist> artists = artistRepository.findAllById(targets.stream().map(RankedTarget::targetId).toList())
                .stream()
                .collect(Collectors.toMap(Artist::getId, Function.identity()));
        Map<Long, String> genres = mainGenres(artists.values());
        List<RankingItemResponseDto> items = new ArrayList<>();
        for (RankedTarget target : targets) {
            Artist artist = artists.get(target.targetId());
            if (artist == null) {
                continue;
            }
            items.add(item(items.size() + 1, ReviewSubjectType.ARTIST, artist.getItunesArtistId(), artist.getName(),
                    null, null, null, null, genres.get(artist.getItunesArtistId()), null, artistMedia.image(artist),
                    target));
        }
        return List.copyOf(items);
    }

    // 곡 수가 같으면 이름순으로 앞선 장르. 같은 장르의 영문·한국 스토어 표기는 화면 이름으로 합쳐서 셈
    private Map<Long, String> mainGenres(Collection<Artist> artists) {
        if (artists.isEmpty()) {
            return Map.of();
        }
        Map<Long, Map<String, Long>> songCounts = new HashMap<>();
        for (ArtistGenreCount row : songRepository.countGenresByArtist(
                artists.stream().map(Artist::getItunesArtistId).toList())) {
            String label = PreferredGenre.labelOf(row.getGenre());
            if (label != null) {
                songCounts.computeIfAbsent(row.getItunesArtistId(), id -> new TreeMap<>())
                        .merge(label, row.getSongCount(), Long::sum);
            }
        }
        Map<Long, String> genres = new HashMap<>();
        songCounts.forEach((artistId, counts) -> genres.put(artistId,
                Collections.max(counts.entrySet(), Map.Entry.comparingByValue()).getKey()));
        return genres;
    }

    private List<RankingItemResponseDto> songItems(List<RankedTarget> targets, Comparator<RankedTarget> rankOrder) {
        Map<Long, Song> songs = songRepository.findAllById(targets.stream().map(RankedTarget::targetId).toList())
                .stream()
                .collect(Collectors.toMap(Song::getId, Function.identity()));

        Map<String, RankedTarget> representatives = new LinkedHashMap<>();
        for (RankedTarget target : targets) {
            Song song = songs.get(target.targetId());
            if (song != null) {
                representatives.merge(SongDuplicates.keyOf(song), target,
                        (current, other) -> REPRESENTATIVE_FIRST.compare(other, current) < 0 ? other : current);
            }
        }

        List<RankingItemResponseDto> items = new ArrayList<>();
        for (RankedTarget target : representatives.values().stream().sorted(rankOrder).limit(MAX_RANK).toList()) {
            Song song = songs.get(target.targetId());
            items.add(item(items.size() + 1, ReviewSubjectType.SONG, song.getItunesTrackId(), song.getTitle(),
                    song.getArtist(), song.visibleImageUrl(), song.getAlbum(), song.getItunesCollectionId(),
                    PreferredGenre.labelOf(song.getGenre()), song.getReleaseYear(), null, target));
        }
        return List.copyOf(items);
    }

    private RankingItemResponseDto item(int rank, ReviewSubjectType type, Long itunesId, String title, String artist,
            String imageUrl, String album, Long itunesCollectionId, String genre, Integer releaseYear,
            ArtistImageDto artistImage, RankedTarget target) {
        Integer knownYear = releaseYear == null || releaseYear <= 0 ? null : releaseYear;
        return new RankingItemResponseDto(rank, type, itunesId, title, artist, imageUrl, album, itunesCollectionId,
                genre, knownYear,
                Math.round(target.average() * 10.0) / 10.0, (int) target.ratingCount(), artistImage);
    }
}
