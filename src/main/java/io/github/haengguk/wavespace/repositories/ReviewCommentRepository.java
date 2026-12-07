package io.github.haengguk.wavespace.repositories;

import io.github.haengguk.wavespace.models.ReviewComment;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.EntityGraph;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.util.Collection;
import java.util.List;
import java.util.Optional;

// 삭제 표시된 댓글은 조회 메서드마다 deletedAt 조건으로 제외
public interface ReviewCommentRepository extends JpaRepository<ReviewComment, Long> {

    // 신고 관리 미리보기. 삭제된 댓글도 포함하고 작성자·리뷰를 함께 읽어 N+1 방지
    @Query("select c from ReviewComment c join fetch c.user join fetch c.review where c.id in :ids")
    List<ReviewComment> findForReportPreview(@Param("ids") Collection<Long> ids);

    @EntityGraph(attributePaths = {"review"})
    Optional<ReviewComment> findByIdAndDeletedAtIsNull(Long id);

    @EntityGraph(attributePaths = {"user"})
    Page<ReviewComment> findByReviewIdAndDeletedAtIsNull(Long reviewId, Pageable pageable);

    List<ReviewComment> findByIdInAndDeletedAtIsNull(Collection<Long> ids);
}
