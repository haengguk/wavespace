package io.github.haengguk.wavespace.services;

import io.github.haengguk.wavespace.dto.MusicListCommentRequestDto;
import io.github.haengguk.wavespace.dto.MusicListCommentResponseDto;
import io.github.haengguk.wavespace.exceptions.BusinessException;
import io.github.haengguk.wavespace.exceptions.ErrorCode;
import io.github.haengguk.wavespace.models.MusicList;
import io.github.haengguk.wavespace.models.MusicListComment;
import io.github.haengguk.wavespace.repositories.MusicListCommentRepository;
import io.github.haengguk.wavespace.repositories.MusicListRepository;
import io.github.haengguk.wavespace.repositories.UserRepository;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.function.Supplier;

@Service
@Transactional(readOnly = true)
public class MusicListCommentService {

    private static final String LIST_NOT_FOUND = "해당 리스트가 없습니다.";
    private static final String COMMENT_NOT_FOUND = "해당 댓글이 없습니다.";

    private final MusicListRepository musicListRepository;
    private final MusicListCommentRepository musicListCommentRepository;
    private final UserRepository userRepository;
    private final NotificationService notificationService;

    public MusicListCommentService(MusicListRepository musicListRepository,
            MusicListCommentRepository musicListCommentRepository, UserRepository userRepository,
            NotificationService notificationService) {
        this.musicListRepository = musicListRepository;
        this.musicListCommentRepository = musicListCommentRepository;
        this.userRepository = userRepository;
        this.notificationService = notificationService;
    }

    public Page<MusicListCommentResponseDto> getComments(Long listId, Pageable pageable, Long viewerId) {
        MusicList list = musicListRepository.findByIdAndDeletedAtIsNull(listId)
                .filter(found -> found.isVisibleTo(viewerId))
                .orElseThrow(() -> new BusinessException(ErrorCode.NOT_FOUND, LIST_NOT_FOUND));
        return musicListCommentRepository.findByListIdAndDeletedAtIsNull(list.getId(), pageable)
                .map(MusicListCommentResponseDto::from);
    }

    // 리스트 행을 잠가 동시 댓글이 댓글 수를 덮어쓰지 않게 함
    @Transactional
    public MusicListCommentResponseDto addComment(Long listId, MusicListCommentRequestDto request, Long userId) {
        MusicList list = musicListRepository.findByIdForUpdate(listId)
                .filter(found -> found.isVisibleTo(userId))
                .orElseThrow(() -> new BusinessException(ErrorCode.NOT_FOUND, LIST_NOT_FOUND));

        MusicListComment comment = new MusicListComment(list, userRepository.getReferenceById(userId),
                request.comment().trim());
        list.increaseCommentCount();
        MusicListComment saved = musicListCommentRepository.save(comment);
        notificationService.notifyListComment(list, saved);
        return MusicListCommentResponseDto.from(saved);
    }

    @Transactional
    public MusicListCommentResponseDto updateComment(Long listId, Long commentId,
            MusicListCommentRequestDto request, Long userId) {
        MusicListComment comment = findOwnedComment(listId, commentId, userId);
        comment.update(request.comment().trim());
        return MusicListCommentResponseDto.from(comment);
    }

    @Transactional
    public void deleteComment(Long listId, Long commentId, Long userId) {
        removeComment(listId, () -> findOwnedComment(listId, commentId, userId));
    }

    // 신고 숨기기. 작성자 확인만 생략하고 카운터·알림 정리는 작성자 삭제와 같은 경로
    @Transactional
    public void hideComment(Long commentId) {
        Long listId = findActiveComment(commentId).getList().getId();
        removeComment(listId, () -> findActiveComment(commentId));
    }

    // 리스트를 먼저 잠가 같은 댓글의 동시 삭제가 카운터를 두 번 차감하지 않게 함
    private void removeComment(Long listId, Supplier<MusicListComment> commentAfterLock) {
        MusicList list = musicListRepository.findByIdForUpdate(listId)
                .orElseThrow(() -> new BusinessException(ErrorCode.NOT_FOUND, LIST_NOT_FOUND));
        MusicListComment comment = commentAfterLock.get();

        list.decreaseCommentCount();
        comment.markDeleted();
        notificationService.removeListCommentNotification(comment.getId());
    }

    private MusicListComment findActiveComment(Long commentId) {
        return musicListCommentRepository.findByIdAndDeletedAtIsNull(commentId)
                .orElseThrow(() -> new BusinessException(ErrorCode.NOT_FOUND, COMMENT_NOT_FOUND));
    }

    private MusicListComment findOwnedComment(Long listId, Long commentId, Long userId) {
        MusicListComment comment = findActiveComment(commentId);
        if (!comment.getList().getId().equals(listId)) {
            throw new BusinessException(ErrorCode.BAD_REQUEST, "해당 리스트의 댓글이 아닙니다.");
        }
        if (!comment.isWrittenBy(userId)) {
            throw new BusinessException(ErrorCode.FORBIDDEN, "댓글 작성자만 수정하거나 삭제할 수 있습니다.");
        }
        return comment;
    }
}
