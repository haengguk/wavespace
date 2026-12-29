package io.github.haengguk.wavespace.services;

import io.github.haengguk.wavespace.config.ReviewTrendingProperties;
import io.github.haengguk.wavespace.dto.AlbumReviewRequestDto;
import io.github.haengguk.wavespace.dto.ArtistRatingSummaryResponseDto;
import io.github.haengguk.wavespace.dto.ArtistReviewRequestDto;
import io.github.haengguk.wavespace.dto.MoreReviewsDto;
import io.github.haengguk.wavespace.dto.ReviewDetailResponseDto;
import io.github.haengguk.wavespace.dto.ReviewPageResponseDto;
import io.github.haengguk.wavespace.dto.ReviewRequestDto;
import io.github.haengguk.wavespace.dto.ReviewResponseDto;
import io.github.haengguk.wavespace.dto.ReviewUpdateRequestDto;
import io.github.haengguk.wavespace.exceptions.BusinessException;
import io.github.haengguk.wavespace.exceptions.ErrorCode;
import io.github.haengguk.wavespace.models.Activity;
import io.github.haengguk.wavespace.models.Album;
import io.github.haengguk.wavespace.models.Artist;
import io.github.haengguk.wavespace.models.RatingScale;
import io.github.haengguk.wavespace.models.Review;
import io.github.haengguk.wavespace.models.ReviewLike;
import io.github.haengguk.wavespace.models.ReviewOrder;
import io.github.haengguk.wavespace.models.ReviewSubjectType;
import io.github.haengguk.wavespace.models.ReviewTargetType;
import io.github.haengguk.wavespace.models.Song;
import io.github.haengguk.wavespace.models.User;
import io.github.haengguk.wavespace.repositories.ActivityRepository;
import io.github.haengguk.wavespace.repositories.AlbumRepository;
import io.github.haengguk.wavespace.repositories.ArtistRepository;
import io.github.haengguk.wavespace.repositories.FollowRepository;
import io.github.haengguk.wavespace.repositories.ReviewBrowseRepository;
import io.github.haengguk.wavespace.repositories.ReviewBrowseRepository.FoldedPage;
import io.github.haengguk.wavespace.repositories.ReviewBrowseRepository.FoldedRest;
import io.github.haengguk.wavespace.repositories.ReviewBrowseRepository.ReviewBrowseFilter;
import io.github.haengguk.wavespace.repositories.ReviewBrowseRepository.TrendingWindow;
import io.github.haengguk.wavespace.repositories.ReviewLikeRepository;
import io.github.haengguk.wavespace.repositories.ReviewRepository;
import io.github.haengguk.wavespace.repositories.ReviewStats;
import io.github.haengguk.wavespace.repositories.UserRepository;
import io.github.haengguk.wavespace.services.catalog.ArtistDigTrackOnDemandService;
import io.github.haengguk.wavespace.services.catalog.ItunesArtistResolver;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageImpl;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Pageable;
import org.springframework.data.domain.Slice;
import org.springframework.data.domain.Sort;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Propagation;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.transaction.support.TransactionTemplate;

import java.math.BigDecimal;
import java.time.Clock;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.util.Collection;
import java.util.List;
import java.util.Optional;
import java.util.Set;
import java.util.stream.Collectors;

@Service
@Transactional(readOnly = true)
public class ReviewService {

    private static final String DUPLICATE_REVIEW_MESSAGE = "이미 이 곡을 평가했습니다.";
    private static final String DUPLICATE_ALBUM_REVIEW_MESSAGE = "이미 이 앨범을 평가했습니다.";
    private static final String DUPLICATE_ARTIST_REVIEW_MESSAGE = "이미 이 아티스트를 평가했습니다.";
    private static final String INVALID_RATING_FILTER_MESSAGE = "별점은 0.5점 단위로 0.5~5.0 사이여야 합니다.";
    public static final int SONG_REVIEW_PAGE_SIZE = 20;
    private static final int MAX_SONG_REVIEW_PAGE_SIZE = 50;
    private static final int MAX_ALBUM_REVIEW_PAGE_SIZE = 50;
    private static final int MAX_ARTIST_REVIEW_PAGE_SIZE = 50;
    private static final int DEFAULT_BROWSE_PAGE_SIZE = 20;
    private static final int MAX_BROWSE_PAGE_SIZE = 50;
    private static final int WEEK_DAYS = 7;

    private final ReviewRepository reviewRepository;
    private final SongService songService;
    private final AlbumService albumService;
    private final AlbumRepository albumRepository;
    private final ReviewLikeRepository reviewLikeRepository;
    private final TransactionTemplate transactionTemplate;
    private final UserRepository userRepository;
    private final ActivityRepository activityRepository;
    private final NotificationService notificationService;
    private final ListenService listenService;
    private final ReviewBrowseRepository reviewBrowseRepository;
    private final ArtistRepository artistRepository;
    private final ItunesArtistResolver artistResolver;
    private final Clock clock;
    private final ReviewTrendingProperties trendingProperties;
    private final ArtistMediaResolver artistMedia;
    private final ArtistDigTrackOnDemandService digTrackOnDemand;
    private final FollowRepository followRepository;

    public ReviewService(ReviewRepository reviewRepository, SongService songService,
            ReviewLikeRepository reviewLikeRepository, TransactionTemplate transactionTemplate,
            UserRepository userRepository, ActivityRepository activityRepository,
            AlbumService albumService, AlbumRepository albumRepository, NotificationService notificationService,
            ListenService listenService, ReviewBrowseRepository reviewBrowseRepository,
            ArtistRepository artistRepository, ItunesArtistResolver artistResolver, Clock clock,
            ReviewTrendingProperties trendingProperties, ArtistMediaResolver artistMedia,
            ArtistDigTrackOnDemandService digTrackOnDemand, FollowRepository followRepository) {
        this.reviewRepository = reviewRepository;
        this.songService = songService;
        this.albumService = albumService;
        this.albumRepository = albumRepository;
        this.reviewLikeRepository = reviewLikeRepository;
        this.transactionTemplate = transactionTemplate;
        this.userRepository = userRepository;
        this.activityRepository = activityRepository;
        this.notificationService = notificationService;
        this.listenService = listenService;
        this.reviewBrowseRepository = reviewBrowseRepository;
        this.artistRepository = artistRepository;
        this.artistResolver = artistResolver;
        this.clock = clock;
        this.trendingProperties = trendingProperties;
        this.artistMedia = artistMedia;
        this.digTrackOnDemand = digTrackOnDemand;
        this.followRepository = followRepository;
    }

    // 곡 조회·생성(외부 호출 포함)은 트랜잭션 밖에서 끝내고, 리뷰 저장만 하나의 트랜잭션으로 묶는다.
    // 4.0점 이상이면 저장을 마친 뒤 그 아티스트를 디깅 시드로 즉시 수집 큐에 넣음
    @Transactional(propagation = Propagation.NOT_SUPPORTED)
    public ReviewResponseDto addReview(ReviewRequestDto reviewRequestDto, Long userId) {
        validateListenedOn(reviewRequestDto.getListenedOn());
        Song song = songService.findOrCreate(reviewRequestDto.getItunesTrackId());
        ReviewResponseDto saved = transactionTemplate.execute(status -> saveReview(song.getId(), reviewRequestDto,
                userId));
        digTrackOnDemand.requestForRating(song.getItunesArtistId(), song.getArtist(), reviewRequestDto.getRating());
        return saved;
    }

    // 앨범도 곡과 같은 방식. 앨범 조회·생성은 트랜잭션 밖에서 끝내고 리뷰 저장만 하나의 트랜잭션으로 묶음
    @Transactional(propagation = Propagation.NOT_SUPPORTED)
    public ReviewResponseDto addAlbumReview(Long itunesCollectionId, AlbumReviewRequestDto request, Long userId) {
        validateListenedOn(request.getListenedOn());
        Album album = albumService.findOrCreate(itunesCollectionId);
        ReviewResponseDto saved = transactionTemplate.execute(status -> saveAlbumReview(album.getId(), request,
                userId));
        digTrackOnDemand.requestForRating(album.getItunesArtistId(), album.getArtist(), request.getRating());
        return saved;
    }

    // 아티스트 확인·등록(외부 호출 포함)은 트랜잭션 밖에서 끝내고 리뷰 저장만 하나의 트랜잭션으로 묶음
    @Transactional(propagation = Propagation.NOT_SUPPORTED)
    public ReviewResponseDto addArtistReview(String artistName, Long itunesArtistId, ArtistReviewRequestDto request,
            Long userId) {
        Long artistId = findOrRegisterArtist(artistName, itunesArtistId);
        ReviewResponseDto saved = transactionTemplate.execute(status -> saveArtistReview(artistId, request, userId));
        digTrackOnDemand.requestForRating(itunesArtistId, artistName, request.getRating());
        return saved;
    }

    // 아티스트 화면을 열면 보통 이미 등록돼 있음. 없을 때만 iTunes로 확인해 등록하고, 확인되지 않으면 쓰지 않음
    private Long findOrRegisterArtist(String artistName, Long itunesArtistId) {
        return artistRepository.findByItunesArtistId(itunesArtistId)
                .or(() -> artistResolver.registerFromItunes(artistName, itunesArtistId)
                        .flatMap(resolved -> artistRepository.findByItunesArtistId(resolved.itunesArtistId())))
                .map(Artist::getId)
                .orElseThrow(() -> new BusinessException(ErrorCode.BAD_REQUEST, "존재하지 않는 아티스트입니다."));
    }

    private ReviewResponseDto saveArtistReview(Long artistId, ArtistReviewRequestDto request, Long userId) {
        User user = userRepository.getReferenceById(userId);
        Artist artist = lockArtist(artistId);

        if (reviewRepository.existsByArtistIdAndUserIdAndDeletedAtIsNull(artist.getId(), userId)) {
            throw new BusinessException(ErrorCode.CONFLICT, DUPLICATE_ARTIST_REVIEW_MESSAGE);
        }

        Review review = new Review();
        review.setArtist(artist);
        review.setRating(request.getRating());
        review.setHeadline(request.getHeadline());
        review.setComment(request.getComment());
        review.setUser(user);
        return toDto(persist(review, DUPLICATE_ARTIST_REVIEW_MESSAGE));
    }

    // 아티스트 행은 사진 동기화도 고쳐 쓰므로 집계 대신 잠금만 걸어 같은 아티스트의 리뷰 쓰기를 줄 세움
    private Artist lockArtist(Long artistId) {
        return artistRepository.findByIdForUpdate(artistId)
                .orElseThrow(() -> new BusinessException(ErrorCode.NOT_FOUND, "해당 아티스트가 없습니다."));
    }

    private ReviewResponseDto saveReview(Long songId, ReviewRequestDto reviewRequestDto, Long userId) {
        User user = userRepository.getReferenceById(userId);
        Song song = songService.lockSong(songId);

        // 같은 곡은 어느 판에서 평가해도 한 사람에 하나
        if (reviewRepository.existsBySongIdInAndUserIdAndDeletedAtIsNull(songService.versionIds(song.getId()), userId)) {
            throw new BusinessException(ErrorCode.CONFLICT, DUPLICATE_REVIEW_MESSAGE);
        }

        Review review = new Review();
        review.setSong(song);
        review.setRating(reviewRequestDto.getRating());
        review.setHeadline(reviewRequestDto.getHeadline());
        review.setComment(reviewRequestDto.getComment());
        review.setUser(user);

        Review savedReview = persist(review, DUPLICATE_REVIEW_MESSAGE);
        songService.updateSongStats(song.getId());
        boolean removed = listenService.recordWithReview(userId, ReviewTargetType.SONG, song.getId(),
                reviewRequestDto.getListenedOn(), reviewRequestDto.isRelisten());
        return toCreatedDto(savedReview, removed);
    }

    private ReviewResponseDto saveAlbumReview(Long albumId, AlbumReviewRequestDto request, Long userId) {
        User user = userRepository.getReferenceById(userId);
        Album album = albumService.lockAlbum(albumId);

        if (reviewRepository.existsByAlbumIdAndUserIdAndDeletedAtIsNull(album.getId(), userId)) {
            throw new BusinessException(ErrorCode.CONFLICT, DUPLICATE_ALBUM_REVIEW_MESSAGE);
        }

        Review review = new Review();
        review.setAlbum(album);
        review.setRating(request.getRating());
        review.setHeadline(request.getHeadline());
        review.setComment(request.getComment());
        review.setUser(user);

        Review savedReview = persist(review, DUPLICATE_ALBUM_REVIEW_MESSAGE);
        albumService.updateAlbumStats(album.getId());
        boolean removed = listenService.recordWithReview(userId, ReviewTargetType.ALBUM, album.getId(),
                request.getListenedOn(), request.isRelisten());
        return toCreatedDto(savedReview, removed);
    }

    // 날짜는 외부 호출과 저장 전에 미리 거르고, 기록은 리뷰와 같은 트랜잭션에서 남김
    private void validateListenedOn(LocalDate listenedOn) {
        if (listenedOn != null) {
            listenService.validateListenedOn(listenedOn);
        }
    }

    private Review persist(Review review, String duplicateMessage) {
        Review savedReview;
        try {
            savedReview = reviewRepository.saveAndFlush(review);
        } catch (DataIntegrityViolationException e) {
            // 동시에 들어온 중복 작성은 위 확인을 통과하므로 유니크 제약 위반으로 판별한다.
            throw new BusinessException(ErrorCode.CONFLICT, duplicateMessage);
        }
        // 활동 기록은 리뷰와 같은 트랜잭션. 저장이 실패하면 리뷰도 함께 롤백
        activityRepository.save(Activity.ofReview(savedReview));
        return savedReview;
    }


    // 삭제된 리뷰는 없는 리뷰와 같게 404. 로그인한 경우에만 좋아요·작성자 팔로우 여부 조회
    public ReviewDetailResponseDto getReviewDetail(Long id, Long viewerId) {
        Review review = reviewRepository.findDetailByIdAndDeletedAtIsNull(id)
                .orElseThrow(() -> new BusinessException(ErrorCode.NOT_FOUND, "해당 리뷰가 없습니다."));
        boolean liked = findLikedReviewIds(viewerId, List.of(review)).contains(id);
        return ReviewDetailResponseDto.from(review, liked, isFollowedBy(viewerId, review.getUser()), artistStatsOf(review),
                artistMedia.image(review.getArtist()), artistMedia.banner(review.getArtist()));
    }

    // 곡·앨범은 대상 행에 저장된 집계를 쓰므로 null
    private ReviewDetailResponseDto.SubjectStats artistStatsOf(Review review) {
        return switch (review.getSubjectType()) {
            case SONG, ALBUM -> null;
            case ARTIST -> {
                ReviewStats stats = reviewRepository.findStatsByArtistId(review.getArtist().getId());
                yield new ReviewDetailResponseDto.SubjectStats(stats.reviewCount().intValue(),
                        roundRating(stats.averageRating()));
            }
        };
    }

    // 곡·앨범에 저장하는 평균과 같은 소수 첫째 자리 반올림
    private static double roundRating(Double average) {
        return average == null ? 0.0 : Math.round(average * 10.0) / 10.0;
    }

    // 본인과 탈퇴 회원은 팔로우 대상이 아니라 조회하지 않음
    private boolean isFollowedBy(Long viewerId, User author) {
        return viewerId != null && author != null && !author.isWithdrawn() && !viewerId.equals(author.getId())
                && followRepository.existsByFollowerIdAndFolloweeId(viewerId, author.getId());
    }

    // rating이 있으면 그 별점 리뷰만, hasText면 글 있는 리뷰만 같은 정렬로. 크기가 1보다 작으면 기본값, 상한 초과는 상한으로 맞춤
    public ReviewPageResponseDto getReviewBySong(Long songId, String sort, BigDecimal rating, boolean hasText,
            int page, int size, Long viewerId) {
        Byte ratingHalf = ratingHalfFilter(rating);
        int pageSize = size < 1 ? SONG_REVIEW_PAGE_SIZE : Math.min(size, MAX_SONG_REVIEW_PAGE_SIZE);
        Pageable pageable = PageRequest.of(Math.max(page, 0), pageSize, songReviewSort(sort));
        List<Long> versionIds = songService.versionIds(songId);
        Slice<Review> slice = hasText
                ? findWrittenSongReviews(versionIds, ratingHalf, pageable)
                : findSongReviews(versionIds, ratingHalf, pageable);
        Set<Long> likedIds = findLikedReviewIds(viewerId, slice.getContent());
        List<ReviewResponseDto> content = slice.getContent().stream()
                .map(review -> toDto(review, likedIds.contains(review.getId())))
                .toList();
        return new ReviewPageResponseDto(content, slice.getNumber(), slice.getSize(), slice.isLast());
    }

    private Slice<Review> findSongReviews(List<Long> versionIds, Byte ratingHalf, Pageable pageable) {
        return ratingHalf == null
                ? reviewRepository.findSliceBySongIdInAndDeletedAtIsNull(versionIds, pageable)
                : reviewRepository.findSliceBySongIdInAndRatingHalfAndDeletedAtIsNull(versionIds, ratingHalf, pageable);
    }

    private Slice<Review> findWrittenSongReviews(List<Long> versionIds, Byte ratingHalf, Pageable pageable) {
        return ratingHalf == null
                ? reviewRepository.findWrittenSliceBySongIds(versionIds, pageable)
                : reviewRepository.findWrittenSliceBySongIdsAndRatingHalf(versionIds, ratingHalf, pageable);
    }

    // likes 외의 값은 기존처럼 최신순. 같은 값끼리는 id로 순서를 고정해 페이지 경계에서 중복·누락 방지
    private Sort songReviewSort(String sort) {
        if ("likes".equals(sort)) {
            return Sort.by(Sort.Direction.DESC, "likeCount", "id");
        }
        return Sort.by(Sort.Direction.DESC, "createdAt", "id");
    }

    // 별점 분포 막대와 같은 반 단위 정수로 비교. 범위 밖이나 0.5 단위가 아닌 값은 작성 검증과 같은 문구의 400
    static Byte ratingHalfFilter(BigDecimal rating) {
        if (rating == null) {
            return null;
        }
        if (!RatingScale.isValid(rating)) {
            throw new BusinessException(ErrorCode.BAD_REQUEST, INVALID_RATING_FILTER_MESSAGE);
        }
        return RatingScale.toHalf(rating);
    }

    @Transactional
    public ReviewResponseDto updateReview(Long id, ReviewUpdateRequestDto reviewRequestDto, Long userId) {
        Review updateReview = findActiveReviewLockingTarget(id, "해당 리뷰가 없습니다");

        validateWriter(updateReview, userId);

        updateReview.update(reviewRequestDto.getRating(), reviewRequestDto.getHeadline(),
                reviewRequestDto.getComment());

        refreshTargetStats(updateReview);
        return toDto(updateReview, findLikedReviewIds(userId, List.of(updateReview)).contains(id));
    }

    @Transactional
    public void deleteReview(Long id, Long userId) {
        Review review = findActiveReviewLockingTarget(id, "해당 리뷰가 없습니다.");
        validateWriter(review, userId);
        removeReview(review);
    }

    // 신고 숨기기. 작성자 확인만 생략하고 통계 재계산은 작성자 삭제와 같은 경로
    @Transactional
    public void hideReview(Long id) {
        removeReview(findActiveReviewLockingTarget(id, "해당 리뷰가 없습니다."));
    }

    private void removeReview(Review review) {
        review.markDeleted();
        refreshTargetStats(review);
    }

    // 앨범 행이 아직 없으면 리뷰도 없으므로 빈 페이지. rating·hasText 규칙은 곡 리뷰 탭과 같음
    public Page<ReviewResponseDto> getReviewByAlbum(Long itunesCollectionId, String sort, BigDecimal rating,
            boolean hasText, int page, int size, Long viewerId) {
        Byte ratingHalf = ratingHalfFilter(rating);
        Pageable pageable = PageRequest.of(Math.max(page, 0), Math.min(Math.max(size, 1), MAX_ALBUM_REVIEW_PAGE_SIZE),
                Sort.by(Sort.Direction.DESC, albumReviewSortProperty(sort)).and(Sort.by(Sort.Direction.DESC, "id")));
        return albumRepository.findByItunesCollectionId(itunesCollectionId)
                .map(album -> withLiked(findAlbumReviews(album.getId(), ratingHalf, hasText, pageable), viewerId))
                .orElseGet(() -> new PageImpl<>(List.of(), pageable, 0));
    }

    private Page<Review> findAlbumReviews(Long albumId, Byte ratingHalf, boolean hasText, Pageable pageable) {
        if (hasText) {
            return ratingHalf == null
                    ? reviewRepository.findWrittenByAlbumId(albumId, pageable)
                    : reviewRepository.findWrittenByAlbumIdAndRatingHalf(albumId, ratingHalf, pageable);
        }
        return ratingHalf == null
                ? reviewRepository.findByAlbumIdAndDeletedAtIsNull(albumId, pageable)
                : reviewRepository.findByAlbumIdAndRatingHalfAndDeletedAtIsNull(albumId, ratingHalf, pageable);
    }

    // 쉼표 뒤 방향 표기(likeCount,desc)는 무시하고 항상 내림차순
    private String albumReviewSortProperty(String sort) {
        String property = sort == null ? "createdAt" : sort.split(",")[0].trim();
        if (!"createdAt".equals(property) && !"likeCount".equals(property)) {
            throw new BusinessException(ErrorCode.BAD_REQUEST, "정렬 기준은 createdAt 또는 likeCount만 사용할 수 있습니다.");
        }
        return property;
    }

    // 아티스트 행이 아직 없으면 평가도 없으므로 외부 조회 없이 전부 0
    public ArtistRatingSummaryResponseDto getArtistRatings(Long itunesArtistId, Long viewerId) {
        Optional<Artist> artist = artistRepository.findByItunesArtistId(itunesArtistId);
        RatingDistribution distribution = artist
                .map(found -> RatingDistribution.from(reviewRepository.countRatingsByArtistId(found.getId())))
                .orElseGet(() -> RatingDistribution.from(List.of()));
        long writtenReviewCount = artist
                .map(found -> reviewRepository.countWrittenByArtistId(found.getId()))
                .orElse(0L);
        ReviewResponseDto myReview = viewerId == null ? null : artist
                .flatMap(found -> reviewRepository.findByArtistIdAndUserIdAndDeletedAtIsNull(found.getId(), viewerId))
                .map(review -> toDto(review, findLikedReviewIds(viewerId, List.of(review))
                        .contains(review.getId())))
                .orElse(null);
        return new ArtistRatingSummaryResponseDto(itunesArtistId, distribution.total(), writtenReviewCount,
                distribution.average(), distribution.buckets(), myReview);
    }

    // 정렬은 popular(좋아요 → 댓글 → 최신) 또는 recent. 마지막 id로 페이지 사이 순서 고정. rating이 있으면 그 별점만.
    // 별점만 남긴 평가는 빈 카드가 되므로 hasText 지정과 관계없이 늘 글 있는 리뷰만
    public Page<ReviewResponseDto> getReviewsByArtist(Long itunesArtistId, String sort, BigDecimal rating, int page,
            int size, Long viewerId) {
        Byte ratingHalf = ratingHalfFilter(rating);
        Pageable pageable = PageRequest.of(Math.max(page, 0), Math.min(Math.max(size, 1), MAX_ARTIST_REVIEW_PAGE_SIZE),
                artistReviewSort(sort));
        return artistRepository.findByItunesArtistId(itunesArtistId)
                .map(artist -> withLiked(findArtistReviews(artist.getId(), ratingHalf, pageable), viewerId))
                .orElseGet(() -> new PageImpl<>(List.of(), pageable, 0));
    }

    private Page<Review> findArtistReviews(Long artistId, Byte ratingHalf, Pageable pageable) {
        return ratingHalf == null
                ? reviewRepository.findWrittenByArtistId(artistId, pageable)
                : reviewRepository.findWrittenByArtistIdAndRatingHalf(artistId, ratingHalf, pageable);
    }

    private Sort artistReviewSort(String sort) {
        if (sort == null || sort.isBlank() || "popular".equals(sort)) {
            return Sort.by(Sort.Direction.DESC, "likeCount", "commentCount", "id");
        }
        if ("recent".equals(sort)) {
            return Sort.by(Sort.Direction.DESC, "createdAt", "id");
        }
        throw new BusinessException(ErrorCode.BAD_REQUEST, "정렬 기준은 popular 또는 recent만 사용할 수 있습니다.");
    }

    public Page<ReviewResponseDto> getReviewBySongId(Long songId, Pageable pageable, Long viewerId) {
        return withLiked(reviewRepository.findBySongIdInAndDeletedAtIsNull(songService.versionIds(songId), pageable),
                viewerId);
    }

    @Transactional
    public void toggleReviewLike(Long reviewId, Long userId) {
        User user = userRepository.getReferenceById(userId);
        Review review = reviewRepository.findByIdForUpdate(reviewId)
                .orElseThrow(() -> new BusinessException(ErrorCode.NOT_FOUND, "해당 리뷰가 없습니다"));

        Optional<ReviewLike> existingLike = reviewLikeRepository
                .findByReviewAndUser(review, user);

        if (existingLike.isPresent()) {
            reviewLikeRepository.delete(existingLike.get());
            review.decreaseLikeCount();
            notificationService.cancelReviewLike(reviewId, userId);
        } else {
            reviewLikeRepository.save(new ReviewLike(user, review, LocalDateTime.now(clock)));
            review.increaseLikeCount();
            notificationService.notifyReviewLike(review, userId);
        }
    }

    public Page<ReviewResponseDto> getAllReviews(Pageable pageable, Long viewerId) {
        return withLiked(reviewRepository.findWrittenReviews(pageable), viewerId);
    }

    // 정렬은 정해진 값만 받아 화이트리스트로 결정. 조건 검증 문구는 순위 API와 같음
    public Page<ReviewResponseDto> browseReviews(String order, String type, String genre, Integer year, Integer decade,
            int page, int size, Long viewerId) {
        ReviewOrder reviewOrder = parseOrder(order);
        ReviewSubjectType targetType = type == null || type.isBlank() ? null : CatalogFilters.reviewSubjectType(type);
        CatalogFilters.YearRange years = CatalogFilters.yearRange(year, decade);
        List<String> genreNames = CatalogFilters.itunesGenreNames(CatalogFilters.optionalGenre(genre));
        LocalDateTime createdFrom = reviewOrder == ReviewOrder.WEEK
                ? LocalDateTime.now(clock).minusDays(WEEK_DAYS)
                : null;

        ReviewBrowseFilter filter = new ReviewBrowseFilter(targetType, genreNames,
                years == null ? null : years.from(), years == null ? null : years.to(), createdFrom);
        int pageSize = size < 1 ? DEFAULT_BROWSE_PAGE_SIZE : Math.min(size, MAX_BROWSE_PAGE_SIZE);
        Pageable pageable = PageRequest.of(Math.max(page, 0), pageSize);
        if (reviewOrder == ReviewOrder.TRENDING) {
            LocalDateTime now = LocalDateTime.now(clock);
            TrendingWindow window = new TrendingWindow(now, now.minusDays(trendingProperties.trendingDays()),
                    trendingProperties.trendingMinReactions());
            return withLiked(reviewBrowseRepository.browseTrending(filter, window, pageable), viewerId);
        }
        // 조건을 건 목록은 결과가 빠져 보이지 않도록 접지 않음
        if (reviewOrder == ReviewOrder.LATEST && filter.isEmpty()) {
            return withRest(reviewBrowseRepository.browseLatestFolded(pageable), viewerId);
        }
        return withLiked(reviewBrowseRepository.browse(filter, reviewOrder, pageable), viewerId);
    }

    private Page<ReviewResponseDto> withRest(FoldedPage folded, Long viewerId) {
        Page<ReviewResponseDto> page = withLiked(folded.page(), viewerId);
        page.forEach(review -> {
            FoldedRest rest = folded.rest().get(review.getId());
            if (rest != null) {
                review.setMoreReviews(new MoreReviewsDto<>(review.getCreatedAt().toLocalDate(), rest.count(),
                        review.getId(), rest.preview().stream().map(this::toDto).toList()));
            }
        });
        return page;
    }

    // 비어 있으면 인기순
    private ReviewOrder parseOrder(String order) {
        if (order == null || order.isBlank()) {
            return ReviewOrder.POPULAR;
        }
        return ReviewOrder.findByCode(order)
                .orElseThrow(() -> new BusinessException(ErrorCode.BAD_REQUEST,
                        "order는 trending, popular, week, latest, oldest, highest, lowest 중 하나여야 합니다."));
    }

    private ReviewResponseDto toCreatedDto(Review review, boolean removedFromListenLater) {
        ReviewResponseDto dto = toDto(review);
        dto.setRemovedFromListenLater(removedFromListenLater);
        return dto;
    }

    private ReviewResponseDto toDto(Review review) {
        return ReviewResponseDto.from(review, artistMedia.image(review.getArtist()));
    }

    private ReviewResponseDto toDto(Review review, boolean liked) {
        return ReviewResponseDto.from(review, liked, artistMedia.image(review.getArtist()));
    }

    private Page<ReviewResponseDto> withLiked(Page<Review> page, Long viewerId) {
        Set<Long> likedIds = findLikedReviewIds(viewerId, page.getContent());
        return page.map(review -> toDto(review, likedIds.contains(review.getId())));
    }

    // 비로그인이거나 목록이 비면 조회하지 않고, 그 외에는 목록 전체를 한 번의 쿼리로 확인한다.
    private Set<Long> findLikedReviewIds(Long viewerId, Collection<Review> reviews) {
        if (viewerId == null || reviews.isEmpty()) {
            return Set.of();
        }
        List<Long> reviewIds = reviews.stream().map(Review::getId).toList();
        return reviewLikeRepository.findLikedReviewIds(viewerId, reviewIds).stream().collect(Collectors.toSet());
    }

    // 대상(곡·앨범·아티스트)을 먼저 잠근 뒤 리뷰를 다시 읽어, 락을 기다리는 사이 삭제된 리뷰는 제외
    private Review findActiveReviewLockingTarget(Long reviewId, String notFoundMessage) {
        Review found = reviewRepository.findByIdAndDeletedAtIsNull(reviewId)
                .orElseThrow(() -> new BusinessException(ErrorCode.NOT_FOUND, notFoundMessage));
        switch (found.getSubjectType()) {
            case ALBUM -> albumService.lockAlbum(found.getAlbum().getId());
            case SONG -> songService.lockSong(found.getSong().getId());
            case ARTIST -> lockArtist(found.getArtist().getId());
        }
        return reviewRepository.findByIdForUpdate(reviewId)
                .orElseThrow(() -> new BusinessException(ErrorCode.NOT_FOUND, notFoundMessage));
    }

    private void refreshTargetStats(Review review) {
        switch (review.getSubjectType()) {
            case ALBUM -> albumService.updateAlbumStats(review.getAlbum().getId());
            case SONG -> songService.updateSongStats(review.getSong().getId());
            // 아티스트 평가는 읽을 때 세므로 갱신할 집계 없음
            case ARTIST -> {
            }
        }
    }

    private void validateWriter(Review review, Long userId) {
        if (!review.isWrittenBy(userId)) {
            throw new BusinessException(ErrorCode.FORBIDDEN, "리뷰 작성자만 수정하거나 삭제할 수 있습니다.");
        }
    }
}
