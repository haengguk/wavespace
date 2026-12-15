package io.github.haengguk.wavespace.services;

import io.github.haengguk.wavespace.dto.PostCommentLikeResponseDto;
import io.github.haengguk.wavespace.dto.PostCommentRequestDto;
import io.github.haengguk.wavespace.dto.PostCommentResponseDto;
import io.github.haengguk.wavespace.exceptions.BusinessException;
import io.github.haengguk.wavespace.exceptions.ErrorCode;
import io.github.haengguk.wavespace.models.Post;
import io.github.haengguk.wavespace.models.PostComment;
import io.github.haengguk.wavespace.models.PostCommentLike;
import io.github.haengguk.wavespace.models.User;
import io.github.haengguk.wavespace.repositories.PostCommentLikeRepository;
import io.github.haengguk.wavespace.repositories.PostCommentRepository;
import io.github.haengguk.wavespace.repositories.PostRepository;
import io.github.haengguk.wavespace.repositories.UserRepository;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.Collection;
import java.util.List;
import java.util.Optional;
import java.util.Set;
import java.util.function.Consumer;
import java.util.stream.Collectors;

@Service
@Transactional(readOnly = true)
public class PostCommentService {

    private final PostRepository postRepository;
    private final PostCommentRepository postCommentRepository;
    private final PostCommentLikeRepository postCommentLikeRepository;
    private final UserRepository userRepository;
    private final NotificationService notificationService;

    public PostCommentService(PostRepository postRepository, PostCommentRepository postCommentRepository,
            PostCommentLikeRepository postCommentLikeRepository,
            UserRepository userRepository, NotificationService notificationService) {
        this.postRepository = postRepository;
        this.postCommentRepository = postCommentRepository;
        this.postCommentLikeRepository = postCommentLikeRepository;
        this.userRepository = userRepository;
        this.notificationService = notificationService;
    }

    @Transactional
    public PostCommentResponseDto addComment(Long postId, PostCommentRequestDto postCommentRequestDto,
            Long userId) {
        User user = userRepository.getReferenceById(userId);
        Post post = postRepository.findByIdForUpdate(postId)
                .orElseThrow(() -> new BusinessException(ErrorCode.NOT_FOUND, "해당 게시글이 없습니다."));

        PostComment comment = new PostComment();
        comment.setPost(post);
        comment.setComment(postCommentRequestDto.getComment());
        comment.setUser(user);

        post.increaseCommentCount();

        PostComment saved = postCommentRepository.save(comment);
        notificationService.notifyPostComment(post, saved);
        return PostCommentResponseDto.from(saved);
    }

    @Transactional
    public PostCommentLikeResponseDto toggleCommentLike(Long commentId, Long userId) {
        User user = userRepository.getReferenceById(userId);
        PostComment comment = postCommentRepository.findByIdForUpdate(commentId)
                .orElseThrow(() -> new BusinessException(ErrorCode.NOT_FOUND, "해당 댓글이 없습니다."));

        Optional<PostCommentLike> existingLike = postCommentLikeRepository
                .findByUserAndPostComment(user, comment);

        boolean liked;
        if (existingLike.isPresent()) {
            postCommentLikeRepository.delete(existingLike.get());
            comment.decreaseLikeCount();
            liked = false;
        } else {
            postCommentLikeRepository.save(new PostCommentLike(user, comment));
            comment.increaseLikeCount();
            liked = true;
        }
        return new PostCommentLikeResponseDto(liked, comment.getLikeCount());
    }

    public Page<PostCommentResponseDto> getCommentsByPostId(Long postId,
            Pageable pageable, Long viewerId) {
        validatePostExists(postId);
        Page<PostComment> page = postCommentRepository.findByPostIdAndDeletedAtIsNull(postId, pageable);
        Set<Long> likedIds = findLikedCommentIds(viewerId, page.getContent());
        return page.map(comment -> PostCommentResponseDto.from(comment, likedIds.contains(comment.getId())));
    }

    // 비로그인이거나 목록이 비면 조회하지 않고, 그 외에는 목록 전체를 한 번의 쿼리로 확인한다.
    private Set<Long> findLikedCommentIds(Long viewerId, Collection<PostComment> comments) {
        if (viewerId == null || comments.isEmpty()) {
            return Set.of();
        }
        List<Long> commentIds = comments.stream().map(PostComment::getId).toList();
        return postCommentLikeRepository.findLikedCommentIds(viewerId, commentIds).stream()
                .collect(Collectors.toSet());
    }

    @Transactional
    public PostCommentResponseDto updateComment(Long postId, Long commentId, PostCommentRequestDto postCommentRequestDto,
            Long userId) {
        validatePostExists(postId);
        PostComment comment = postCommentRepository.findByIdAndDeletedAtIsNull(commentId)
                .orElseThrow(() -> new BusinessException(ErrorCode.NOT_FOUND, "해당 댓글이 없습니다."));

        validateComment(postId, comment, userId);

        comment.update(postCommentRequestDto.getComment());

        return PostCommentResponseDto.from(comment, findLikedCommentIds(userId, List.of(comment)).contains(commentId));
    }

    @Transactional
    public void deleteComment(Long postId, Long commentId, Long userId) {
        removeComment(postId, commentId, comment -> validateComment(postId, comment, userId));
    }

    // 신고 숨기기. 작성자 확인만 생략하고 카운터·알림 정리는 작성자 삭제와 같은 경로
    @Transactional
    public void hideComment(Long commentId) {
        Long postId = postCommentRepository.findByIdAndDeletedAtIsNull(commentId)
                .orElseThrow(() -> new BusinessException(ErrorCode.NOT_FOUND, "해당 댓글이 없습니다."))
                .getPost().getId();
        removeComment(postId, commentId, comment -> {
        });
    }

    private void removeComment(Long postId, Long commentId, Consumer<PostComment> check) {
        // 게시글을 먼저 잠가 같은 댓글의 동시 삭제가 카운터를 두 번 차감하지 않게 함
        Post post = postRepository.findByIdForUpdate(postId)
                .orElseThrow(() -> new BusinessException(ErrorCode.NOT_FOUND, "해당 게시글이 없습니다."));

        PostComment comment = postCommentRepository.findByIdAndDeletedAtIsNull(commentId)
                .orElseThrow(() -> new BusinessException(ErrorCode.NOT_FOUND, "해당 댓글이 없습니다."));
        check.accept(comment);

        post.decreaseCommentCount();

        comment.markDeleted();
        notificationService.removePostCommentNotification(commentId);
    }

    private void validatePostExists(Long postId) {
        if (!postRepository.existsByIdAndDeletedAtIsNull(postId)) {
            throw new BusinessException(ErrorCode.NOT_FOUND, "해당 게시글이 없습니다.");
        }
    }

    private void validateComment(Long postId, PostComment comment, Long userId) {
        if (!comment.getPost().getId().equals(postId)) {
            throw new BusinessException(ErrorCode.BAD_REQUEST, "해당 게시글의 댓글이 아닙니다.");
        }
        if (!comment.isWrittenBy(userId)) {
            throw new BusinessException(ErrorCode.FORBIDDEN, "댓글 작성자만 수정하거나 삭제할 수 있습니다.");
        }
    }
}
