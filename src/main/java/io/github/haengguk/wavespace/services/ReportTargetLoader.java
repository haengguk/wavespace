package io.github.haengguk.wavespace.services;

import io.github.haengguk.wavespace.models.MusicList;
import io.github.haengguk.wavespace.models.MusicListComment;
import io.github.haengguk.wavespace.models.Post;
import io.github.haengguk.wavespace.models.PostComment;
import io.github.haengguk.wavespace.models.ReportTargetType;
import io.github.haengguk.wavespace.models.Review;
import io.github.haengguk.wavespace.models.ReviewSubject;
import io.github.haengguk.wavespace.models.ReviewComment;
import io.github.haengguk.wavespace.repositories.MusicListCommentRepository;
import io.github.haengguk.wavespace.repositories.MusicListRepository;
import io.github.haengguk.wavespace.repositories.PostCommentRepository;
import io.github.haengguk.wavespace.repositories.PostRepository;
import io.github.haengguk.wavespace.repositories.ReviewCommentRepository;
import io.github.haengguk.wavespace.repositories.ReviewRepository;
import org.springframework.stereotype.Component;

import java.util.Collection;
import java.util.EnumMap;
import java.util.HashMap;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;

// 신고 대상 미리보기를 유형별로 id를 모아 한 번씩 조회(N+1 방지). 삭제된 대상도 "이미 삭제됨"으로 보여야 하므로 삭제 여부와 상관없이 읽음
@Component
public class ReportTargetLoader {

    static final int PREVIEW_LENGTH = 200;

    private final ReviewRepository reviewRepository;
    private final PostRepository postRepository;
    private final PostCommentRepository postCommentRepository;
    private final MusicListRepository musicListRepository;
    private final MusicListCommentRepository musicListCommentRepository;
    private final ReviewCommentRepository reviewCommentRepository;

    public ReportTargetLoader(
            ReviewRepository reviewRepository,
            PostRepository postRepository,
            PostCommentRepository postCommentRepository,
            MusicListRepository musicListRepository,
            MusicListCommentRepository musicListCommentRepository,
            ReviewCommentRepository reviewCommentRepository) {
        this.reviewRepository = reviewRepository;
        this.postRepository = postRepository;
        this.postCommentRepository = postCommentRepository;
        this.musicListRepository = musicListRepository;
        this.musicListCommentRepository = musicListCommentRepository;
        this.reviewCommentRepository = reviewCommentRepository;
    }

    public ReportTarget load(ReportTargetType type, Long id) {
        return loadAll(Map.of(type, Set.of(id))).get(new TargetKey(type, id));
    }

    // 결과에는 요청한 모든 키가 들어 있고, 행이 없는 대상은 ReportTarget.missing
    public Map<TargetKey, ReportTarget> loadAll(Map<ReportTargetType, ? extends Collection<Long>> idsByType) {
        Map<TargetKey, ReportTarget> result = new HashMap<>();
        idsByType.forEach((type, ids) -> {
            if (ids.isEmpty()) {
                return;
            }
            for (ReportTarget target : fetch(type, ids)) {
                result.put(new TargetKey(type, target.id()), target);
            }
            for (Long id : ids) {
                result.putIfAbsent(new TargetKey(type, id), ReportTarget.missing(type, id));
            }
        });
        return result;
    }

    public static Map<ReportTargetType, Set<Long>> group(Collection<TargetKey> keys) {
        Map<ReportTargetType, Set<Long>> idsByType = new EnumMap<>(ReportTargetType.class);
        for (TargetKey key : keys) {
            idsByType.computeIfAbsent(key.type(), ignored -> new LinkedHashSet<>()).add(key.id());
        }
        return idsByType;
    }

    private List<ReportTarget> fetch(ReportTargetType type, Collection<Long> ids) {
        return switch (type) {
            case REVIEW -> reviewRepository.findForReportPreview(ids).stream().map(this::ofReview).toList();
            case POST -> postRepository.findForReportPreview(ids).stream().map(this::ofPost).toList();
            case POST_COMMENT -> postCommentRepository.findForReportPreview(ids).stream()
                    .map(this::ofPostComment).toList();
            case LIST -> musicListRepository.findForReportPreview(ids).stream().map(this::ofList).toList();
            case LIST_COMMENT -> musicListCommentRepository.findForReportPreview(ids).stream()
                    .map(this::ofListComment).toList();
            case REVIEW_COMMENT -> reviewCommentRepository.findForReportPreview(ids).stream()
                    .map(this::ofReviewComment).toList();
        };
    }

    private ReportTarget ofReview(Review review) {
        String title = ReviewSubject.of(review).title();
        return new ReportTarget(ReportTargetType.REVIEW, review.getId(), preview(review.getComment()), title,
                "/reviews/" + review.getId(), review.getDeletedAt() != null, review.getUser());
    }

    private ReportTarget ofPost(Post post) {
        return new ReportTarget(ReportTargetType.POST, post.getId(), preview(post.getContent()), post.getTitle(),
                "/board/" + post.getId(), post.getDeletedAt() != null, post.getUser());
    }

    // 댓글은 부모가 삭제되면 화면에서 볼 수 없으므로 함께 삭제된 것으로 표시
    private ReportTarget ofPostComment(PostComment comment) {
        Post post = comment.getPost();
        return new ReportTarget(ReportTargetType.POST_COMMENT, comment.getId(), preview(comment.getComment()),
                post.getTitle(), "/board/" + post.getId(),
                comment.getDeletedAt() != null || post.getDeletedAt() != null, comment.getUser());
    }

    private ReportTarget ofList(MusicList list) {
        return new ReportTarget(ReportTargetType.LIST, list.getId(), preview(list.getDescription()), list.getTitle(),
                "/lists/" + list.getId(), list.getDeletedAt() != null, list.getUser());
    }

    private ReportTarget ofListComment(MusicListComment comment) {
        MusicList list = comment.getList();
        return new ReportTarget(ReportTargetType.LIST_COMMENT, comment.getId(), preview(comment.getComment()),
                list.getTitle(), "/lists/" + list.getId(),
                comment.getDeletedAt() != null || list.getDeletedAt() != null, comment.getUser());
    }

    private ReportTarget ofReviewComment(ReviewComment comment) {
        Review review = comment.getReview();
        return new ReportTarget(ReportTargetType.REVIEW_COMMENT, comment.getId(), preview(comment.getComment()),
                null, "/reviews/" + review.getId(),
                comment.getDeletedAt() != null || review.getDeletedAt() != null, comment.getUser());
    }

    private static String preview(String text) {
        if (text == null) {
            return null;
        }
        String trimmed = text.strip();
        return trimmed.length() <= PREVIEW_LENGTH ? trimmed : trimmed.substring(0, PREVIEW_LENGTH);
    }

    public record TargetKey(ReportTargetType type, Long id) {
    }
}
