package io.github.haengguk.wavespace.services;

import io.github.haengguk.wavespace.dto.FeedItemResponseDto;
import io.github.haengguk.wavespace.dto.FeedPageResponseDto;
import io.github.haengguk.wavespace.exceptions.BusinessException;
import io.github.haengguk.wavespace.exceptions.ErrorCode;
import io.github.haengguk.wavespace.models.Activity;
import io.github.haengguk.wavespace.models.Review;
import io.github.haengguk.wavespace.repositories.ActivityRepository;
import io.github.haengguk.wavespace.repositories.ReviewLikeRepository;
import io.github.haengguk.wavespace.repositories.ReviewRepository;
import io.github.haengguk.wavespace.repositories.UserRepository;
import org.springframework.data.domain.PageRequest;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.Set;
import java.util.function.Function;
import java.util.stream.Collectors;

@Service
@Transactional(readOnly = true)
public class FeedService {

    public static final int DEFAULT_PAGE_SIZE = 20;
    public static final int MAX_PAGE_SIZE = 50;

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
        return toPage(rows, pageSize, viewerId);
    }

    public FeedPageResponseDto getAllFeed(Long viewerId, Long cursor, int size) {
        int pageSize = pageSizeOf(size);
        List<Activity> rows = activityRepository.findAllVisible(cursorOf(cursor), lookAhead(pageSize));
        return toPage(rows, pageSize, viewerId);
    }

    public FeedPageResponseDto getUserActivities(Long userId, Long viewerId, Long cursor, int size) {
        // 탈퇴했거나 없는 사용자는 구분하지 않고 같은 404로 응답
        userRepository.findById(userId)
                .filter(user -> !user.isWithdrawn())
                .orElseThrow(() -> new BusinessException(ErrorCode.NOT_FOUND, "사용자를 찾을 수 없습니다."));
        int pageSize = pageSizeOf(size);
        List<Activity> rows = activityRepository.findByActor(userId, cursorOf(cursor), lookAhead(pageSize));
        return toPage(rows, pageSize, viewerId);
    }

    // 한 건 더 읽어 다음 페이지 유무를 판단. 다음 커서는 이번 페이지 마지막 활동의 id
    private FeedPageResponseDto toPage(List<Activity> rows, int pageSize, Long viewerId) {
        boolean hasNext = rows.size() > pageSize;
        List<Activity> activities = hasNext ? rows.subList(0, pageSize) : rows;
        Long nextCursor = hasNext ? activities.get(activities.size() - 1).getId() : null;

        // 리뷰 원본과 좋아요 여부를 한 번씩만 조회. 항목 수와 무관하게 쿼리 수 고정
        Map<Long, Review> reviews = loadReviews(activities);
        Set<Long> likedReviewIds = likedIds(viewerId, reviews.keySet());

        List<FeedItemResponseDto> items = activities.stream()
                .map(activity -> toItem(activity, reviews, likedReviewIds))
                .flatMap(Optional::stream)
                .toList();
        return new FeedPageResponseDto(items, nextCursor);
    }

    // 활동을 읽은 뒤 원본이 삭제된 드문 경우는 해당 항목만 제외
    private Optional<FeedItemResponseDto> toItem(Activity activity, Map<Long, Review> reviews,
            Set<Long> likedReviewIds) {
        return Optional.ofNullable(reviews.get(activity.getReview().getId()))
                .map(found -> FeedItemResponseDto.ofReview(activity, found, likedReviewIds.contains(found.getId()),
                        artistMedia.image(found.getArtist())));
    }

    private Map<Long, Review> loadReviews(List<Activity> activities) {
        List<Long> ids = activities.stream()
                .map(activity -> activity.getReview().getId())
                .toList();
        if (ids.isEmpty()) {
            return Map.of();
        }
        return reviewRepository.findByIdInAndDeletedAtIsNull(ids).stream()
                .collect(Collectors.toMap(Review::getId, Function.identity()));
    }

    // 비로그인이거나 대상이 없으면 조회하지 않고, 그 외에는 한 번의 쿼리로 확인
    private Set<Long> likedIds(Long viewerId, Set<Long> reviewIds) {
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
