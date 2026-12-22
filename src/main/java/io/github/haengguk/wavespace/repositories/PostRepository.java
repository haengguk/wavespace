package io.github.haengguk.wavespace.repositories;

import io.github.haengguk.wavespace.models.Post;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.EntityGraph;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import jakarta.persistence.LockModeType;

import java.time.LocalDateTime;
import java.util.Collection;
import java.util.List;
import java.util.Optional;

// 삭제 표시된 게시글은 조회 메서드마다 deletedAt 조건으로 제외한다.
public interface PostRepository extends JpaRepository<Post, Long> {

    // 신고 관리 미리보기. 삭제된 글도 포함하고 작성자를 함께 읽어 N+1 방지
    @Query("select p from Post p join fetch p.user where p.id in :ids")
    List<Post> findForReportPreview(@Param("ids") Collection<Long> ids);
    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("select post from Post post where post.id = :id and post.deletedAt is null")
    Optional<Post> findByIdForUpdate(@Param("id") Long id);

    Optional<Post> findByIdAndDeletedAtIsNull(Long id);

    @EntityGraph(attributePaths = {"user", "song"})
    List<Post> findByIdInAndDeletedAtIsNull(Collection<Long> ids);

    boolean existsByIdAndDeletedAtIsNull(Long id);

    @EntityGraph(attributePaths = {"user", "song"})
    Page<Post> findByDeletedAtIsNull(Pageable pageable);

    @EntityGraph(attributePaths = {"user", "song"})
    Page<Post> findByNoticeAtIsNullAndDeletedAtIsNull(Pageable pageable);

    List<Post> findByNoticeAtIsNotNullAndDeletedAtIsNullOrderByNoticeAtDescIdDesc();

    long countByNoticeAtIsNotNullAndDeletedAtIsNull();

    @EntityGraph(attributePaths = {"user"})
    List<Post> findBySongIdAndDeletedAtIsNull(Long songId, Pageable pageable);

    @EntityGraph(attributePaths = {"song"})
    Page<Post> findByUserIdAndDeletedAtIsNull(Long userId, Pageable pageable);

    long countByUserIdAndDeletedAtIsNull(Long userId);

    @EntityGraph(attributePaths = {"song"})
    List<Post> findByUserIdAndDeletedAtIsNullOrderByCreatedAtDesc(Long userId);

    // 같은 곡의 다른 판을 묶고 쓴 사람을 중복 없이 세도록 곡·작성자 단위로 반환
    @Query("""
            select new io.github.haengguk.wavespace.repositories.SongMention(
                song.id, post.user.id, count(post), max(post.createdAt))
            from Post post join post.song song
            where post.deletedAt is null and song.catalogStatus = ACTIVE and post.createdAt >= :since
            group by song.id, post.user.id
            """)
    List<SongMention> findSongMentionsSince(@Param("since") LocalDateTime since);
}
