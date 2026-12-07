package io.github.haengguk.wavespace.repositories;

import io.github.haengguk.wavespace.models.Notification;
import io.github.haengguk.wavespace.models.NotificationType;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.time.LocalDateTime;
import java.util.List;

public interface NotificationRepository extends JpaRepository<Notification, Long> {

    // 대상이 삭제된 알림은 limit 전에 거름. 자바에서 빼면 페이지가 비는 문제 방지.
    // 댓글 알림은 댓글과 글·리스트가 모두 살아 있어야 보임
    String TARGET_ALIVE = """
            (
                n.type = FOLLOW
                or (n.type = REVIEW_LIKE and exists (
                    select 1 from Review r where r.id = n.targetId and r.deletedAt is null))
                or (n.type = POST_LIKE and exists (
                    select 1 from Post p where p.id = n.targetId and p.deletedAt is null))
                or (n.type = LIST_LIKE and exists (
                    select 1 from MusicList l where l.id = n.targetId and l.deletedAt is null))
                or (n.type = POST_COMMENT and exists (
                    select 1 from PostComment c where c.id = n.commentId and c.deletedAt is null
                    and c.post.deletedAt is null))
                or (n.type = LIST_COMMENT and exists (
                    select 1 from MusicListComment c where c.id = n.commentId and c.deletedAt is null
                    and c.list.deletedAt is null))
                or (n.type = REVIEW_COMMENT and exists (
                    select 1 from ReviewComment c where c.id = n.commentId and c.deletedAt is null
                    and c.review.deletedAt is null))
            )
            """;

    // 받는 사람이 탈퇴했으면 같은 문장에서 걸러 삽입하지 않음. 유니크 충돌은 트랜잭션을 중단시키지 않고 무시.
    // 파라미터 타입 추론 실패를 피하려고 값마다 형변환
    @Modifying(flushAutomatically = true)
    @Query(value = """
            insert into notifications (recipient_id, actor_id, type, created_at)
            select cast(:recipientId as bigint), cast(:actorId as bigint), 'FOLLOW', cast(:createdAt as timestamp)
            where exists (select 1 from users u where u.id = :recipientId and u.deleted_at is null)
            on conflict do nothing
            """, nativeQuery = true)
    int insertFollow(@Param("recipientId") Long recipientId, @Param("actorId") Long actorId,
            @Param("createdAt") LocalDateTime createdAt);

    @Modifying(flushAutomatically = true)
    @Query(value = """
            insert into notifications (recipient_id, actor_id, type, target_id, created_at)
            select cast(:recipientId as bigint), cast(:actorId as bigint), cast(:type as varchar),
                   cast(:targetId as bigint), cast(:createdAt as timestamp)
            where exists (select 1 from users u where u.id = :recipientId and u.deleted_at is null)
            on conflict do nothing
            """, nativeQuery = true)
    int insertLike(@Param("recipientId") Long recipientId, @Param("actorId") Long actorId,
            @Param("type") String type, @Param("targetId") Long targetId,
            @Param("createdAt") LocalDateTime createdAt);

    @Modifying(flushAutomatically = true)
    @Query(value = """
            insert into notifications (recipient_id, actor_id, type, target_id, comment_id, created_at)
            select cast(:recipientId as bigint), cast(:actorId as bigint), cast(:type as varchar),
                   cast(:targetId as bigint), cast(:commentId as bigint), cast(:createdAt as timestamp)
            where exists (select 1 from users u where u.id = :recipientId and u.deleted_at is null)
            on conflict do nothing
            """, nativeQuery = true)
    int insertComment(@Param("recipientId") Long recipientId, @Param("actorId") Long actorId,
            @Param("type") String type, @Param("targetId") Long targetId, @Param("commentId") Long commentId,
            @Param("createdAt") LocalDateTime createdAt);

    // 이미 읽은 알림은 기록으로 유지하고 안 읽은 알림만 삭제
    @Modifying(flushAutomatically = true)
    @Query("""
            delete from Notification n
            where n.actor.id = :actorId and n.type = :type and n.targetId = :targetId and n.readAt is null
            """)
    int deleteUnreadLike(@Param("actorId") Long actorId, @Param("type") NotificationType type,
            @Param("targetId") Long targetId);

    @Modifying(flushAutomatically = true)
    @Query("""
            delete from Notification n
            where n.actor.id = :actorId and n.recipientId = :recipientId and n.type = FOLLOW and n.readAt is null
            """)
    int deleteUnreadFollow(@Param("actorId") Long actorId, @Param("recipientId") Long recipientId);

    // 댓글 id는 글·리스트·리뷰 댓글 사이에 겹치므로 유형까지 일치해야 삭제
    @Modifying(flushAutomatically = true)
    @Query("delete from Notification n where n.type = :type and n.commentId = :commentId")
    int deleteByComment(@Param("type") NotificationType type, @Param("commentId") Long commentId);

    @Modifying(flushAutomatically = true)
    @Query("delete from Notification n where n.recipientId = :userId or n.actor.id = :userId")
    int deleteAllByUserId(@Param("userId") Long userId);

    @Query("""
            select n from Notification n join fetch n.actor
            where n.recipientId = :recipientId and n.actor.deletedAt is null and n.id < :cursor
            and\s""" + TARGET_ALIVE + """
            order by n.id desc
            """)
    List<Notification> findPage(@Param("recipientId") Long recipientId, @Param("cursor") Long cursor,
            Pageable pageable);

    // 목록과 같은 조건으로 세어 배지 숫자와 목록이 어긋나지 않게 함
    @Query("""
            select count(n) from Notification n
            where n.recipientId = :recipientId and n.readAt is null and n.actor.deletedAt is null
            and\s""" + TARGET_ALIVE)
    long countUnread(@Param("recipientId") Long recipientId);

    @Modifying(flushAutomatically = true)
    @Query("""
            update Notification n set n.readAt = :now
            where n.recipientId = :recipientId and n.readAt is null and n.createdAt <= :now
            """)
    int markAllRead(@Param("recipientId") Long recipientId, @Param("now") LocalDateTime now);
}
