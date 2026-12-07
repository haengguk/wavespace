package io.github.haengguk.wavespace.repositories;

import io.github.haengguk.wavespace.models.PostComment;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.EntityGraph;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import jakarta.persistence.LockModeType;

import java.util.Collection;
import java.util.List;
import java.util.Optional;

// 삭제 표시된 댓글은 조회 메서드마다 deletedAt 조건으로 제외한다.
public interface PostCommentRepository extends JpaRepository<PostComment, Long> {

    // 신고 관리 미리보기. 삭제된 댓글도 포함하고 작성자·게시글을 함께 읽어 N+1 방지
    @Query("select c from PostComment c join fetch c.user join fetch c.post where c.id in :ids")
    List<PostComment> findForReportPreview(@Param("ids") Collection<Long> ids);
    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("select comment from PostComment comment where comment.id = :id and comment.deletedAt is null")
    Optional<PostComment> findByIdForUpdate(@Param("id") Long id);

    Optional<PostComment> findByIdAndDeletedAtIsNull(Long id);

    List<PostComment> findByPostIdAndDeletedAtIsNull(Long postId);

    List<PostComment> findByIdInAndDeletedAtIsNull(Collection<Long> ids);

    @EntityGraph(attributePaths = {"user"})
    Page<PostComment> findByPostIdAndDeletedAtIsNull(Long postId, Pageable pageable);
}
