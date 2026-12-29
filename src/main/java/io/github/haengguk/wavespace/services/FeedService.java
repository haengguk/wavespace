package io.github.haengguk.wavespace.services;

import io.github.haengguk.wavespace.dto.FeedItemResponseDto;
import io.github.haengguk.wavespace.dto.FeedItemResponseDto.GroupedRating;
import io.github.haengguk.wavespace.dto.FeedItemResponseDto.RatingGroup;
import io.github.haengguk.wavespace.dto.FeedItemResponseDto.ReviewSummary;
import io.github.haengguk.wavespace.dto.FeedPageResponseDto;
import io.github.haengguk.wavespace.dto.MoreReviewsDto;
import io.github.haengguk.wavespace.exceptions.BusinessException;
import io.github.haengguk.wavespace.exceptions.ErrorCode;
import io.github.haengguk.wavespace.models.Activity;
import io.github.haengguk.wavespace.models.Review;
import io.github.haengguk.wavespace.models.ReviewSubjectType;
import io.github.haengguk.wavespace.repositories.ActivityRepository;
import io.github.haengguk.wavespace.repositories.ActivityRepository.FoldedReviewRow;
import io.github.haengguk.wavespace.repositories.ActivityRepository.GroupedRatingRow;
import io.github.haengguk.wavespace.repositories.ReviewLikeRepository;
import io.github.haengguk.wavespace.repositories.ReviewRepository;
import io.github.haengguk.wavespace.repositories.UserRepository;
import org.springframework.data.domain.PageRequest;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.LocalDate;
import java.util.List;
import java.util.Map;
import java.util.Objects;
import java.util.Set;
import java.util.function.Function;
import java.util.stream.Collectors;
import java.util.stream.Stream;

@Service
@Transactional(readOnly = true)
public class FeedService {

    public static final int DEFAULT_PAGE_SIZE = 20;
    public static final int MAX_PAGE_SIZE = 50;
    // 묶음 줄에 먼저 보일 평가 수
    static final int GROUP_PREVIEW_SIZE = 6;
    // 접어 둔 글 리뷰에서 커버만 먼저 보일 수
    static final int FOLD_PREVIEW_SIZE = 3;

    private final ActivityRepository activityRepository;
    private final ReviewRepository reviewRepository;
    private final ReviewLikeRepository reviewLikeRepository;
    private final UserRepository userRepository;
    private final ArtistMediaResolver artistMedia;

    public FeedService(ActivityRepository activityRepository, ReviewRepository reviewRepository,
            ReviewLikeRepository reviewLikeRepository, UserRepository userRepository,
            ArtistMediaResolver artistMedia) {
        this.activityRepository = activityRepository;
        this.reviewRepository = reviewRepository;
        this.reviewLikeRepository = reviewLikeRepository;
        this.userRepository = userRepository;
        this.artistMedia = artistMedia;
    }

    public FeedPageResponseDto getFeed(Long viewerId, Long cursor, int size) {
        int pageSize = pageSizeOf(size);
        List<Activity> rows = activityRepository.findFeed(viewerId, cursorOf(cursor), lookAhead(pageSize));
        return toPage(rows, pageSize, viewerId, true);
    }

    public FeedPageResponseDto getAllFeed(Long viewerId, Long cursor, int size) {
        int pageSize = pageSizeOf(size);
        List<Activity> rows = activityRepository.findAllVisible(cursorOf(cursor), lookAhead(pageSize));
        return toPage(rows, pageSize, viewerId, true);
    }

    // 피드에서 한 줄로 묶인 평가를 펼친 목록
    public FeedPageResponseDto getRatings(Long actorId, LocalDate date, Long viewerId, Long cursor, int size) {
        requireActiveUser(actorId);
        int pageSize = pageSizeOf(size);
        List<Activity> rows = activityRepository.findRatings(actorId, date.atStartOfDay(),
                date.plusDays(1).atStartOfDay(), cursorOf(cursor), lookAhead(pageSize));
        return toPage(rows, pageSize, viewerId, false);
    }

    // 한 사람이 하루에 쓴 글 리뷰 중 접어 둔 나머지를 펼친 목록. 리뷰 화면에 이미 공개된 글이라 작성자 상태는 확인하지 않음
    public FeedPageResponseDto getFoldedReviews(Long actorId, LocalDate date, Long afterReviewId, Long viewerId,
            Long cursor, int size) {
        int pageSize = pageSizeOf(size);
        List<Activity> rows = activityRepository.findFoldedReviews(actorId, date.atStartOfDay(),
                date.plusDays(1).atStartOfDay(), afterReviewId, cursorOf(cursor), lookAhead(pageSize));
        return toPage(rows, pageSize, viewerId, false);
    }

    public FeedPageResponseDto getUserActivities(Long userId, Long viewerId, Long cursor, int size) {
        requireActiveUser(userId);
        int pageSize = pageSizeOf(size);
        List<Activity> rows = activityRepository.findByActor(userId, cursorOf(cursor), lookAhead(pageSize));
        return toPage(rows, pageSize, viewerId, false);
    }

    // 탈퇴했거나 없는 사용자는 구분하지 않고 같은 404로 응답
    private void requireActiveUser(Long userId) {
        userRepository.findById(userId)
                .filter(user -> !user.isWithdrawn())
                .orElseThrow(() -> new BusinessException(ErrorCode.NOT_FOUND, "사용자를 찾을 수 없습니다."));
    }

    // 한 건 더 읽어 다음 페이지 유무를 판단. 다음 커서는 이번 페이지 마지막 활동의 id
    private FeedPageResponseDto toPage(List<Activity> rows, int pageSize, Long viewerId, boolean folded) {
        boolean hasNext = rows.size() > pageSize;
        List<Activity> activities = hasNext ? rows.subList(0, pageSize) : rows;
        Long nextCursor = hasNext ? activities.get(activities.size() - 1).getId() : null;

        // 묶음, 리뷰 원본, 좋아요 여부를 한 번씩만 조회. 항목 수와 무관하게 쿼리 수 고정
        Map<Long, List<GroupedRatingRow>> groups = folded ? loadGroups(activities) : Map.of();
        Map<Long, List<FoldedReviewRow>> rest = folded ? loadFoldedReviews(activities) : Map.of();
        Map<Long, ReviewSummary> reviews = loadReviews(activities, groups, rest, viewerId);
        // 활동을 읽은 뒤 원본이 삭제된 드문 경우는 해당 항목만 제외
        List<FeedItemResponseDto> items = activities.stream()
                .filter(activity -> reviews.containsKey(activity.getReview().getId()))
                .map(activity -> FeedItemResponseDto.ofReview(activity, reviews.get(activity.getReview().getId()),
                        ratingGroup(activity, groups.get(activity.getId()), reviews),
                        moreReviews(activity, rest.get(activity.getId()), reviews)))
                .toList();
        return new FeedPageResponseDto(items, nextCursor);
    }

    // 그날 별점만 준 평가가 모자라면 묶지 않고 하나씩 보임
    private Map<Long, List<GroupedRatingRow>> loadGroups(List<Activity> activities) {
        if (activities.isEmpty()) {
            return Map.of();
        }
        List<Long> ids = activities.stream().map(Activity::getId).toList();
        return activityRepository.findGroupedRatings(ids, GROUP_PREVIEW_SIZE).stream()
                .filter(row -> row.getTotal() >= ActivityRepository.MIN_GROUPED_RATINGS)
                .collect(Collectors.groupingBy(GroupedRatingRow::getLatestId));
    }

    private Map<Long, List<FoldedReviewRow>> loadFoldedReviews(List<Activity> activities) {
        if (activities.isEmpty()) {
            return Map.of();
        }
        List<Long> ids = activities.stream().map(Activity::getId).toList();
        return activityRepository.findFoldedReviewRows(ids, FOLD_PREVIEW_SIZE).stream()
                .collect(Collectors.groupingBy(FoldedReviewRow::getShownId));
    }

    private MoreReviewsDto<ReviewSummary> moreReviews(Activity activity, List<FoldedReviewRow> rows,
            Map<Long, ReviewSummary> reviews) {
        if (rows == null) {
            return null;
        }
        List<ReviewSummary> items = rows.stream()
                .map(row -> reviews.get(row.getReviewId()))
                .filter(Objects::nonNull)
                .toList();
        return new MoreReviewsDto<>(activity.getCreatedAt().toLocalDate(), rows.get(0).getTotal(),
                activity.getReview().getId(), items);
    }

    private RatingGroup ratingGroup(Activity activity, List<GroupedRatingRow> rows, Map<Long, ReviewSummary> reviews) {
        if (rows == null) {
            return null;
        }
        List<GroupedRating> items = rows.stream()
                .filter(row -> reviews.containsKey(row.getReviewId()))
                .map(row -> new GroupedRating(row.getActivityId(), reviews.get(row.getReviewId())))
                .toList();
        GroupedRatingRow first = rows.get(0);
        return new RatingGroup(activity.getCreatedAt().toLocalDate(), first.getTotal(), sharedType(first), items);
    }

    private ReviewSubjectType sharedType(GroupedRatingRow row) {
        if (row.getAlbums() == row.getTotal()) {
            return ReviewSubjectType.ALBUM;
        }
        if (row.getArtists() == row.getTotal()) {
            return ReviewSubjectType.ARTIST;
        }
        return row.getAlbums() + row.getArtists() == 0 ? ReviewSubjectType.SONG : null;
    }

    private Map<Long, ReviewSummary> loadReviews(List<Activity> activities, Map<Long, List<GroupedRatingRow>> groups,
            Map<Long, List<FoldedReviewRow>> rest, Long viewerId) {
        Set<Long> ids = Stream.of(
                        activities.stream().map(activity -> activity.getReview().getId()),
                        groups.values().stream().flatMap(List::stream).map(GroupedRatingRow::getReviewId),
                        rest.values().stream().flatMap(List::stream).map(FoldedReviewRow::getReviewId))
                .flatMap(Function.identity())
                .collect(Collectors.toSet());
        if (ids.isEmpty()) {
            return Map.of();
        }
        List<Review> reviews = reviewRepository.findByIdInAndDeletedAtIsNull(ids);
        Set<Long> likedReviewIds = likedIds(viewerId, reviews.stream().map(Review::getId).toList());
        return reviews.stream().collect(Collectors.toMap(Review::getId,
                review -> FeedItemResponseDto.summaryOf(review, likedReviewIds.contains(review.getId()),
                        artistMedia.image(review.getArtist()))));
    }

    // 비로그인이거나 대상이 없으면 조회하지 않고, 그 외에는 한 번의 쿼리로 확인
    private Set<Long> likedIds(Long viewerId, List<Long> reviewIds) {
        if (viewerId == null || reviewIds.isEmpty()) {
            return Set.of();
        }
        return Set.copyOf(reviewLikeRepository.findLikedReviewIds(viewerId, reviewIds));
    }

    private PageRequest lookAhead(int pageSize) {
        return PageRequest.of(0, pageSize + 1);
    }

    private int pageSizeOf(int size) {
        return size < 1 ? DEFAULT_PAGE_SIZE : Math.min(size, MAX_PAGE_SIZE);
    }

    // 첫 페이지는 커서가 없으므로 모든 id보다 큰 값으로 대신
    private Long cursorOf(Long cursor) {
        return cursor == null ? Long.MAX_VALUE : cursor;
    }
}
