package io.github.haengguk.wavespace.services;

import io.github.haengguk.wavespace.dto.NotificationPageResponseDto;
import io.github.haengguk.wavespace.dto.NotificationResponseDto;
import io.github.haengguk.wavespace.dto.UnreadCountResponseDto;
import io.github.haengguk.wavespace.models.MusicList;
import io.github.haengguk.wavespace.models.MusicListComment;
import io.github.haengguk.wavespace.models.Notification;
import io.github.haengguk.wavespace.models.NotificationType;
import io.github.haengguk.wavespace.models.Post;
import io.github.haengguk.wavespace.models.PostComment;
import io.github.haengguk.wavespace.models.Review;
import io.github.haengguk.wavespace.models.ReviewComment;
import io.github.haengguk.wavespace.repositories.MusicListCommentRepository;
import io.github.haengguk.wavespace.repositories.MusicListRepository;
import io.github.haengguk.wavespace.repositories.NotificationRepository;
import io.github.haengguk.wavespace.repositories.PostCommentRepository;
import io.github.haengguk.wavespace.repositories.PostRepository;
import io.github.haengguk.wavespace.repositories.ReviewCommentRepository;
import io.github.haengguk.wavespace.repositories.ReviewRepository;
import org.springframework.data.domain.PageRequest;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.LocalDateTime;
import java.util.Collection;
import java.util.EnumSet;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.Set;
import java.util.function.Function;
import java.util.stream.Collectors;

@Service
@Transactional(readOnly = true)
public class NotificationInboxService {

    public static final int DEFAULT_PAGE_SIZE = 20;
    public static final int MAX_PAGE_SIZE = 50;

    private static final Set<NotificationType> REVIEW_TYPES =
            EnumSet.of(NotificationType.REVIEW_LIKE, NotificationType.REVIEW_COMMENT);
    private static final Set<NotificationType> POST_TYPES =
            EnumSet.of(NotificationType.POST_LIKE, NotificationType.POST_COMMENT);
    private static final Set<NotificationType> LIST_TYPES =
            EnumSet.of(NotificationType.LIST_LIKE, NotificationType.LIST_COMMENT);

    private final NotificationRepository notificationRepository;
    private final ReviewRepository reviewRepository;
    private final PostRepository postRepository;
    private final PostCommentRepository postCommentRepository;
    private final MusicListRepository musicListRepository;
    private final MusicListCommentRepository musicListCommentRepository;
    private final ReviewCommentRepository reviewCommentRepository;

    public NotificationInboxService(NotificationRepository notificationRepository, ReviewRepository reviewRepository,
            PostRepository postRepository, PostCommentRepository postCommentRepository,
            MusicListRepository musicListRepository, MusicListCommentRepository musicListCommentRepository,
            ReviewCommentRepository reviewCommentRepository) {
        this.notificationRepository = notificationRepository;
        this.reviewRepository = reviewRepository;
        this.postRepository = postRepository;
        this.postCommentRepository = postCommentRepository;
        this.musicListRepository = musicListRepository;
        this.musicListCommentRepository = musicListCommentRepository;
        this.reviewCommentRepository = reviewCommentRepository;
    }

    public NotificationPageResponseDto getNotifications(Long userId, Long cursor, int size) {
        int pageSize = size < 1 ? DEFAULT_PAGE_SIZE : Math.min(size, MAX_PAGE_SIZE);
        // 한 건 더 읽어 다음 페이지 유무를 판단. 첫 페이지는 모든 id보다 큰 값으로 대신
        List<Notification> rows = notificationRepository.findPage(userId, cursor == null ? Long.MAX_VALUE : cursor,
                PageRequest.of(0, pageSize + 1));
        boolean hasNext = rows.size() > pageSize;
        List<Notification> page = hasNext ? rows.subList(0, pageSize) : rows;
        Long nextCursor = hasNext ? page.get(page.size() - 1).getId() : null;

        // 대상 종류별로 id를 모아 한 번씩만 조회. 알림 수와 무관하게 쿼리 수 고정
        Map<Long, Review> reviews = loadById(idsOf(page, REVIEW_TYPES),
                reviewRepository::findByIdInAndDeletedAtIsNull, Review::getId);
        Map<Long, Post> posts = loadById(idsOf(page, POST_TYPES),
                postRepository::findByIdInAndDeletedAtIsNull, Post::getId);
        Map<Long, MusicList> lists = loadById(idsOf(page, LIST_TYPES),
                musicListRepository::findByIdInAndDeletedAtIsNull, MusicList::getId);
        Map<Long, PostComment> postComments = loadById(
                commentIdsOf(page, NotificationType.POST_COMMENT),
                postCommentRepository::findByIdInAndDeletedAtIsNull, PostComment::getId);
        Map<Long, MusicListComment> listComments = loadById(
                commentIdsOf(page, NotificationType.LIST_COMMENT),
                musicListCommentRepository::findByIdInAndDeletedAtIsNull, MusicListComment::getId);
        Map<Long, ReviewComment> reviewComments = loadById(
                commentIdsOf(page, NotificationType.REVIEW_COMMENT),
                reviewCommentRepository::findByIdInAndDeletedAtIsNull, ReviewComment::getId);

        List<NotificationResponseDto> items = page.stream()
                .map(notification -> toItem(notification, reviews, posts, lists, postComments, listComments,
                        reviewComments))
                .flatMap(Optional::stream)
                .toList();
        return new NotificationPageResponseDto(items, nextCursor);
    }

    public UnreadCountResponseDto countUnread(Long userId) {
        return new UnreadCountResponseDto(notificationRepository.countUnread(userId));
    }

    // 지금까지 쌓인 알림만 읽음 처리. 이 요청 도중 들어온 알림은 안 읽음으로 유지
    @Transactional
    public void markAllRead(Long userId) {
        notificationRepository.markAllRead(userId, LocalDateTime.now());
    }

    // 목록을 읽은 뒤 대상이 삭제된 드문 경우는 해당 항목만 제외
    private Optional<NotificationResponseDto> toItem(Notification notification, Map<Long, Review> reviews,
            Map<Long, Post> posts, Map<Long, MusicList> lists, Map<Long, PostComment> postComments,
            Map<Long, MusicListComment> listComments, Map<Long, ReviewComment> reviewComments) {
        Long targetId = notification.getTargetId();
        Long commentId = notification.getCommentId();
        return switch (notification.getType()) {
            case FOLLOW -> Optional.of(NotificationResponseDto.of(notification, null, null));
            case REVIEW_LIKE -> Optional.ofNullable(reviews.get(targetId))
                    .map(review -> NotificationResponseDto.of(notification,
                            NotificationResponseDto.targetOf(review), null));
            case REVIEW_COMMENT -> {
                Review review = reviews.get(targetId);
                ReviewComment comment = reviewComments.get(commentId);
                yield review == null || comment == null ? Optional.empty()
                        : Optional.of(NotificationResponseDto.of(notification, NotificationResponseDto.targetOf(review),
                                NotificationResponseDto.commentOf(comment.getId(), comment.getComment())));
            }
            case POST_LIKE -> Optional.ofNullable(posts.get(targetId))
                    .map(post -> NotificationResponseDto.of(notification, NotificationResponseDto.targetOf(post), null));
            case LIST_LIKE -> Optional.ofNullable(lists.get(targetId))
                    .map(list -> NotificationResponseDto.of(notification, NotificationResponseDto.targetOf(list), null));
            case POST_COMMENT -> {
                Post post = posts.get(targetId);
                PostComment comment = postComments.get(commentId);
                yield post == null || comment == null ? Optional.empty()
                        : Optional.of(NotificationResponseDto.of(notification, NotificationResponseDto.targetOf(post),
                                NotificationResponseDto.commentOf(comment.getId(), comment.getComment())));
            }
            case LIST_COMMENT -> {
                MusicList list = lists.get(targetId);
                MusicListComment comment = listComments.get(commentId);
                yield list == null || comment == null ? Optional.empty()
                        : Optional.of(NotificationResponseDto.of(notification, NotificationResponseDto.targetOf(list),
                                NotificationResponseDto.commentOf(comment.getId(), comment.getComment())));
            }
        };
    }

    private Set<Long> idsOf(List<Notification> page, Set<NotificationType> types) {
        return page.stream()
                .filter(notification -> types.contains(notification.getType()))
                .map(Notification::getTargetId)
                .collect(Collectors.toSet());
    }

    private Set<Long> commentIdsOf(List<Notification> page, NotificationType type) {
        return page.stream()
                .filter(notification -> notification.getType() == type)
                .map(Notification::getCommentId)
                .collect(Collectors.toSet());
    }

    private <T> Map<Long, T> loadById(Set<Long> ids, Function<Collection<Long>, List<T>> loader,
            Function<T, Long> idOf) {
        if (ids.isEmpty()) {
            return Map.of();
        }
        return loader.apply(ids).stream().collect(Collectors.toMap(idOf, Function.identity()));
    }
}
