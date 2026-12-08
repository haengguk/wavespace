package io.github.haengguk.wavespace.repositories;

import io.github.haengguk.wavespace.models.DigAction;
import io.github.haengguk.wavespace.models.DigFeedback;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.time.LocalDateTime;
import java.util.Optional;

public interface DigFeedbackRepository extends JpaRepository<DigFeedback, Long> {

    // 같은 곡을 동시에 두 번 판단해도 유니크 충돌 없이 나중 요청이 덮어씀. 처음 판단 시각은 유지.
    // 파라미터 타입 추론 실패를 피하려고 값마다 형변환
    @Modifying(flushAutomatically = true)
    @Query(value = """
            insert into dig_feedback (user_id, song_id, action, source, seed_artist_id, via_user_id, via_list_id,
                                      created_at, updated_at)
            values (cast(:userId as bigint), cast(:songId as bigint), cast(:action as varchar),
                    cast(:source as varchar), cast(:seedArtistId as bigint), cast(:viaUserId as bigint),
                    cast(:viaListId as bigint), cast(:judgedAt as timestamp), cast(:judgedAt as timestamp))
            on conflict (user_id, song_id) do update
            set action = excluded.action, source = excluded.source, seed_artist_id = excluded.seed_artist_id,
                via_user_id = excluded.via_user_id, via_list_id = excluded.via_list_id,
                updated_at = excluded.updated_at
            """, nativeQuery = true)
    int upsert(@Param("userId") Long userId, @Param("songId") Long songId, @Param("action") String action,
            @Param("source") String source, @Param("seedArtistId") Long seedArtistId,
            @Param("viaUserId") Long viaUserId, @Param("viaListId") Long viaListId,
            @Param("judgedAt") LocalDateTime judgedAt);

    // 조회 후 삭제로 나누면 그 사이 바뀐 평가까지 지울 수 있어 조건부 삭제 한 번으로 처리
    @Modifying(flushAutomatically = true)
    @Query("""
            delete from DigFeedback feedback
            where feedback.userId = :userId and feedback.songId = :songId and feedback.action <> :kept
            """)
    int deleteUnless(@Param("userId") Long userId, @Param("songId") Long songId, @Param("kept") DigAction kept);

    boolean existsByUserIdAndSongIdAndAction(Long userId, Long songId, DigAction action);

    Page<DigFeedback> findByUserIdAndAction(Long userId, DigAction action, Pageable pageable);

    @Modifying(flushAutomatically = true)
    @Query("delete from DigFeedback feedback where feedback.userId = :userId")
    int deleteAllByUserId(@Param("userId") Long userId);

    // 탈퇴자를 거쳐 발견한 기록은 남기고 출처만 비움
    @Modifying(flushAutomatically = true)
    @Query("update DigFeedback feedback set feedback.viaUserId = null where feedback.viaUserId = :userId")
    int clearViaUser(@Param("userId") Long userId);

    // 시드 아티스트와 곡 아티스트(둘 다 iTunes ID)가 비슷한 아티스트로 이어져 있으면 시드의 artists.id
    @Query(value = """
            select seed.id
            from artist_similars link
            join artists seed on seed.id = link.artist_id
            join artists target on target.id = link.similar_artist_id
            where seed.itunes_artist_id = :seedItunesArtistId and target.itunes_artist_id = :songItunesArtistId
            limit 1
            """, nativeQuery = true)
    Optional<Long> findLinkedSeedArtistId(@Param("seedItunesArtistId") Long seedItunesArtistId,
            @Param("songItunesArtistId") Long songItunesArtistId);

    @Query(value = """
            select exists (
                select 1 from lists list
                join list_items item on item.list_id = list.id
                where list.id = :listId and list.is_private = false and list.deleted_at is null
                  and item.song_id = :songId)
            """, nativeQuery = true)
    boolean isSongInPublicList(@Param("listId") Long listId, @Param("songId") Long songId);
}
