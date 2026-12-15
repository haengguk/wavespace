package io.github.haengguk.wavespace.services;

import io.github.haengguk.wavespace.dto.AlbumRatingSummaryResponseDto;
import io.github.haengguk.wavespace.dto.AlbumResponseDto;
import io.github.haengguk.wavespace.dto.AlbumStatusResponseDto;
import io.github.haengguk.wavespace.dto.AlbumTrackResponseDto;
import io.github.haengguk.wavespace.dto.ItunesAlbumLookup;
import io.github.haengguk.wavespace.dto.ItunesResponseDto.ItunesResultDto;
import io.github.haengguk.wavespace.dto.PopularAlbumResponseDto;
import io.github.haengguk.wavespace.dto.ReviewResponseDto;
import io.github.haengguk.wavespace.exceptions.BusinessException;
import io.github.haengguk.wavespace.exceptions.ErrorCode;
import io.github.haengguk.wavespace.models.Album;
import io.github.haengguk.wavespace.models.ChartEntry;
import io.github.haengguk.wavespace.models.ChartType;
import io.github.haengguk.wavespace.models.Song;
import io.github.haengguk.wavespace.repositories.AlbumRepository;
import io.github.haengguk.wavespace.repositories.ChartEntryRepository;
import io.github.haengguk.wavespace.repositories.ListenLaterRepository;
import io.github.haengguk.wavespace.repositories.ListenRepository;
import io.github.haengguk.wavespace.repositories.ListenStats;
import io.github.haengguk.wavespace.repositories.ReviewRepository;
import io.github.haengguk.wavespace.repositories.ReviewStats;
import io.github.haengguk.wavespace.repositories.SongRepository;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Propagation;
import org.springframework.transaction.annotation.Transactional;

import java.util.Comparator;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Objects;
import java.util.Optional;
import java.util.function.Function;
import java.util.stream.Collectors;

@Service
@Transactional(readOnly = true)
public class AlbumService {

    private static final String DEFAULT_COUNTRY = "KR";
    private static final int MAX_POPULAR_LIMIT = 50;
    private static final String NOT_FOUND_MESSAGE = "해당 앨범이 없습니다";

    private final AlbumRepository albumRepository;
    private final SongRepository songRepository;
    private final ReviewRepository reviewRepository;
    private final ChartEntryRepository chartEntryRepository;
    private final MusicSearchService musicSearchService;
    private final ListenLaterRepository listenLaterRepository;
    private final ListenRepository listenRepository;

    public AlbumService(AlbumRepository albumRepository, SongRepository songRepository,
            ReviewRepository reviewRepository, ChartEntryRepository chartEntryRepository,
            MusicSearchService musicSearchService, ListenLaterRepository listenLaterRepository,
            ListenRepository listenRepository) {
        this.albumRepository = albumRepository;
        this.songRepository = songRepository;
        this.reviewRepository = reviewRepository;
        this.chartEntryRepository = chartEntryRepository;
        this.musicSearchService = musicSearchService;
        this.listenLaterRepository = listenLaterRepository;
        this.listenRepository = listenRepository;
    }

    // 외부 조회와 앨범 저장을 각각 짧은 트랜잭션으로 처리하려고 호출자의 트랜잭션 밖에서만 실행
    @Transactional(propagation = Propagation.NEVER)
    public Album findOrCreate(Long itunesCollectionId) {
        Optional<Album> existing = albumRepository.findByItunesCollectionId(itunesCollectionId);
        if (existing.isPresent()) {
            return existing.get();
        }

        // 위조 방지를 위해 클라이언트 값 대신 iTunes lookup 결과 사용
        Album newAlbum = musicSearchService.lookupAlbum(itunesCollectionId)
                .orElseThrow(() -> new BusinessException(ErrorCode.BAD_REQUEST, "존재하지 않는 앨범입니다."))
                .album()
                .toAlbum();
        try {
            return albumRepository.saveAndFlush(newAlbum);
        } catch (DataIntegrityViolationException e) {
            // 동시에 같은 앨범을 만든 요청이 먼저 저장했으면 그 앨범 사용
            return albumRepository.findByItunesCollectionId(itunesCollectionId).orElseThrow(() -> e);
        }
    }

    // 외부 호출 중 DB 커넥션을 잡지 않도록 트랜잭션 밖에서 실행
    @Transactional(propagation = Propagation.NEVER)
    public AlbumResponseDto getAlbum(Long itunesCollectionId) {
        Optional<Album> stored = albumRepository.findByItunesCollectionId(itunesCollectionId);
        Optional<ItunesAlbumLookup> lookup = lookupOrFallback(itunesCollectionId, stored.isPresent());
        if (stored.isEmpty() && lookup.isEmpty()) {
            throw new BusinessException(ErrorCode.NOT_FOUND, NOT_FOUND_MESSAGE);
        }

        Album fresh = lookup.map(found -> found.album().toAlbum()).orElse(null);
        Album album = stored.orElse(fresh);
        musicSearchService.prefetchArtistMedia(album.getItunesArtistId());
        List<ItunesResultDto> tracks = lookup.map(ItunesAlbumLookup::tracks).orElse(List.of());
        return AlbumResponseDto.of(album, fresh, toTrackResponses(tracks, album.isActive()));
    }

    // 앨범 행이 있으면 iTunes 장애 중에도 행 정보로 응답
    private Optional<ItunesAlbumLookup> lookupOrFallback(Long itunesCollectionId, boolean hasStoredAlbum) {
        try {
            return musicSearchService.lookupAlbum(itunesCollectionId);
        } catch (BusinessException e) {
            if (!hasStoredAlbum) {
                throw e;
            }
            return Optional.empty();
        }
    }

    // 저장된 곡의 통계는 IN 쿼리 한 번으로 조회. 스토어에서 빠진 앨범은 커버·링크처럼 미리듣기도 숨김
    private List<AlbumTrackResponseDto> toTrackResponses(List<ItunesResultDto> tracks, boolean showPreview) {
        List<Long> trackIds = tracks.stream().map(ItunesResultDto::getTrackId).filter(Objects::nonNull).toList();
        Map<Long, Song> songsByTrackId = trackIds.isEmpty() ? Map.of()
                : songRepository.findByItunesTrackIdIn(trackIds).stream()
                        .collect(Collectors.toMap(Song::getItunesTrackId, Function.identity()));

        return tracks.stream()
                .sorted(Comparator
                        .comparing(ItunesResultDto::getDiscNumber, Comparator.nullsLast(Comparator.naturalOrder()))
                        .thenComparing(ItunesResultDto::getTrackNumber, Comparator.nullsLast(Comparator.naturalOrder())))
                .map(track -> {
                    Song song = songsByTrackId.get(track.getTrackId());
                    return new AlbumTrackResponseDto(track.getTrackId(), track.getTrackNumber(),
                            track.getDiscNumber(), track.getTrackName(), track.getArtistName(),
                            toDurationMs(track.getTrackTimeMillis()),
                            showPreview ? track.getPreviewUrl() : null,
                            song == null ? null : song.getId(),
                            song == null ? 0.0 : song.getAverageRating(),
                            song == null ? 0 : song.getReviewCount());
                })
                .toList();
    }

    private Integer toDurationMs(Long millis) {
        if (millis == null || millis <= 0 || millis > Integer.MAX_VALUE) {
            return null;
        }
        return millis.intValue();
    }

    // 앨범 행이 없으면 리뷰가 없는 것이므로 외부 조회 없이 전부 0
    public AlbumRatingSummaryResponseDto getRatingSummary(Long itunesCollectionId) {
        Optional<Album> album = albumRepository.findByItunesCollectionId(itunesCollectionId);
        RatingDistribution distribution = album
                .map(found -> RatingDistribution.from(reviewRepository.countRatingsByAlbumId(found.getId())))
                .orElseGet(() -> RatingDistribution.from(List.of()));
        long writtenReviewCount = album.map(found -> reviewRepository.countWrittenByAlbumId(found.getId())).orElse(0L);
        return new AlbumRatingSummaryResponseDto(itunesCollectionId, distribution.total(), writtenReviewCount,
                distribution.average(), distribution.buckets());
    }

    // 앨범 행이 없으면 리뷰·기록·나중에 듣기도 없으므로 조회 없이 빈 상태
    public AlbumStatusResponseDto getStatus(Long itunesCollectionId, Long userId) {
        Optional<Album> album = albumRepository.findByItunesCollectionId(itunesCollectionId);
        if (album.isEmpty()) {
            return new AlbumStatusResponseDto(false, null, false, 0, null);
        }
        Long albumId = album.get().getId();
        ReviewResponseDto myReview = reviewRepository.findByAlbumIdAndUserIdAndDeletedAtIsNull(albumId, userId)
                // 앨범 리뷰라 아티스트 사진 없음
                .map(review -> ReviewResponseDto.from(review, null))
                .orElse(null);
        ListenStats listens = listenRepository.findStatsByAlbum(userId, albumId);
        return new AlbumStatusResponseDto(myReview != null, myReview,
                listenLaterRepository.existsByAlbumIdAndUserId(albumId, userId),
                listens.countOrZero(), listens.lastListenedOn());
    }

    public List<PopularAlbumResponseDto> getPopular(String country, int limit) {
        String chartCountry = country == null ? DEFAULT_COUNTRY : country.toUpperCase(Locale.ROOT);
        if (!chartCountry.matches("[A-Z]{2}")) {
            throw new BusinessException(ErrorCode.BAD_REQUEST, "국가 코드는 두 글자여야 합니다.");
        }
        int size = Math.min(Math.max(limit, 1), MAX_POPULAR_LIMIT);

        List<ChartEntry> entries = chartEntryRepository
                .findByCountryAndChartTypeOrderByRankAsc(chartCountry, ChartType.ALBUMS).stream()
                .filter(entry -> entry.getItunesCollectionId() != null)
                .limit(size)
                .toList();
        if (entries.isEmpty()) {
            return List.of();
        }

        Map<Long, Album> stored = albumRepository
                .findByItunesCollectionIdIn(entries.stream().map(ChartEntry::getItunesCollectionId).toList())
                .stream()
                .collect(Collectors.toMap(Album::getItunesCollectionId, Function.identity()));
        return entries.stream().map(entry -> toPopular(entry, stored.get(entry.getItunesCollectionId()))).toList();
    }

    // 스토어에서 내려간 앨범은 Apple 자산을 숨김
    private PopularAlbumResponseDto toPopular(ChartEntry entry, Album stored) {
        if (stored == null) {
            return new PopularAlbumResponseDto(entry.getRank(), null, entry.getItunesCollectionId(),
                    entry.getTitle(), entry.getArtistName(), entry.getImageUrl(), entry.getStoreUrl(), 0, 0.0);
        }
        boolean active = stored.isActive();
        return new PopularAlbumResponseDto(entry.getRank(), stored.getId(), entry.getItunesCollectionId(),
                entry.getTitle(), entry.getArtistName(), active ? entry.getImageUrl() : null,
                active ? entry.getStoreUrl() : null, stored.getReviewCount(), stored.getAverageRating());
    }

    // 리뷰 통계를 바꾸는 쓰기는 앨범 행을 먼저 잠근 뒤 시작. 리뷰 INSERT가 앨범 행에 거는 FK 락과 엇갈려 교착하는 것 방지
    @Transactional
    public Album lockAlbum(Long albumId) {
        return albumRepository.findByIdForUpdate(albumId)
                .orElseThrow(() -> new BusinessException(ErrorCode.NOT_FOUND, NOT_FOUND_MESSAGE));
    }

    @Transactional
    public void updateAlbumStats(Long albumId) {
        Album album = lockAlbum(albumId);
        ReviewStats stats = reviewRepository.findStatsByAlbumId(albumId);
        album.applyReviewStats(stats.reviewCount(), stats.averageRating());
    }
}
