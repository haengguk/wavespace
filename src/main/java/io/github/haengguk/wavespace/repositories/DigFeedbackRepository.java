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
import java.util.Collection;
import java.util.Optional;

public interface DigFeedbackRepository extends JpaRepository<DigFeedback, Long> {

    // 같은 곡을 동시에 두 번 판단해도 유니크 충돌 없이 나중 요청이 덮어씀. 처음 판단 시각은 유지.
    // 파라미터 타입 추론 실패를 피하려고 값마다 형변환
    @Modifying(flushAutomatically = true)
    @Query(value = """
            insert into dig_feedback (user_id, song_id, action, source, seed_artist_id, seed_kind, via_user_id,
                                      via_list_id, created_at, updated_at)
            values (cast(:userId as bigint), cast(:songId as bigint), cast(:action as varchar),
                    cast(:source as varchar), cast(:seedArtistId as bigint), cast(:seedKind as varchar),
                    cast(:viaUserId as bigint), cast(:viaListId as bigint), cast(:judgedAt as timestamp),
                    cast(:judgedAt as timestamp))
            on conflict (user_id, song_id) do update
            set action = excluded.action, source = excluded.source, seed_artist_id = excluded.seed_artist_id,
                seed_kind = excluded.seed_kind, via_user_id = excluded.via_user_id,
                via_list_id = excluded.via_list_id, updated_at = excluded.updated_at
            """, nativeQuery = true)
    int upsert(@Param("userId") Long userId, @Param("songId") Long songId, @Param("action") String action,
            @Param("source") String source, @Param("seedArtistId") Long seedArtistId,
            @Param("seedKind") String seedKind, @Param("viaUserId") Long viaUserId,
            @Param("viaListId") Long viaListId, @Param("judgedAt") LocalDateTime judgedAt);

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

    // 시드 아티스트와 곡 아티스트(둘 다 iTunes ID)가 비슷한 아티스트로 이어져 있으면 시드의 artists.id.
    // 곡 아티스트가 시드를 비슷한 아티스트로 둔 역방향(시드 MBID로만 적힌 줄 포함)도 인정
    @Query(value = """
            select seed.id
            from artists seed
            join artists target on target.itunes_artist_id = :songItunesArtistId
            join artist_similars link
                 on (link.artist_id = seed.id and link.similar_artist_id = target.id)
                 or (link.artist_id = target.id and link.similar_artist_id = seed.id)
                 or (link.artist_id = target.id and link.similar_mbid = seed.musicbrainz_id)
            where seed.itunes_artist_id = :seedItunesArtistId and seed.id <> target.id
            limit 1
            """, nativeQuery = true)
    Optional<Long> findLinkedSeedArtistId(@Param("seedItunesArtistId") Long seedItunesArtistId,
            @Param("songItunesArtistId") Long songItunesArtistId);

    // 시드와 어느 방향으로든 이어진 아티스트가 곡 아티스트를 비슷하다고 꼽았으면 시드의 artists.id
    @Query(value = """
            select seed.id
            from artists seed
            join artists target on target.itunes_artist_id = :songItunesArtistId and target.id <> seed.id
            join artist_similars hop on hop.similar_artist_id = target.id and hop.artist_id <> seed.id
            join artist_similars link
                 on (link.artist_id = seed.id and link.similar_artist_id = hop.artist_id)
                 or (link.artist_id = hop.artist_id and link.similar_artist_id = seed.id)
                 or (link.artist_id = hop.artist_id and link.similar_mbid = seed.musicbrainz_id)
            where seed.itunes_artist_id = :seedItunesArtistId
            limit 1
            """, nativeQuery = true)
    Optional<Long> findSecondHopSeedArtistId(@Param("seedItunesArtistId") Long seedItunesArtistId,
            @Param("songItunesArtistId") Long songItunesArtistId);

    // 곡 아티스트가 시드와 같은 레이블을 쓰거나, 허용한 유통사를 함께 쓰면 시드의 artists.id.
    // 레이블 칸에 적힌 큰 유통사는 같은 레이블로 보지 않음
    @Query(value = """
            select seed.id
            from artists seed
            join artist_labels seed_label on seed_label.artist_id = seed.id
            join artists target on target.itunes_artist_id = :songItunesArtistId and target.id <> seed.id
            join artist_labels target_label on target_label.artist_id = target.id
                 and target_label.kind = seed_label.kind and target_label.normalized = seed_label.normalized
            where seed.itunes_artist_id = :seedItunesArtistId
              and ((seed_label.kind = 'LABEL' and seed_label.normalized not in (:largeDistributors))
                   or seed_label.normalized in (:distributors))
            limit 1
            """, nativeQuery = true)
    Optional<Long> findLabelMateSeedArtistId(@Param("seedItunesArtistId") Long seedItunesArtistId,
            @Param("songItunesArtistId") Long songItunesArtistId, @Param("distributors") Collection<String> distributors,
            @Param("largeDistributors") Collection<String> largeDistributors);

    // 곡 아티스트와 시드가 같은 하위 장르를 하나라도 가지면 시드의 artists.id
    @Query(value = """
            select seed.id
            from artists seed
            join artist_subgenres seed_subgenre on seed_subgenre.itunes_artist_id = seed.itunes_artist_id
            join artist_subgenres target_subgenre on target_subgenre.subgenre_id = seed_subgenre.subgenre_id
                 and target_subgenre.itunes_artist_id = :songItunesArtistId
            where seed.itunes_artist_id = :seedItunesArtistId and seed.itunes_artist_id <> :songItunesArtistId
            limit 1
            """, nativeQuery = true)
    Optional<Long> findSubgenreSeedArtistId(@Param("seedItunesArtistId") Long seedItunesArtistId,
            @Param("songItunesArtistId") Long songItunesArtistId);

    // 나 아닌 누군가가 시드 아티스트 곡을 높게 평가(또는 디깅에서 담기)하고 이 곡도 높게 평가했으면 시드의 artists.id
    @Query(value = """
            select seed.id
            from artists seed
            where seed.itunes_artist_id = :seedItunesArtistId
              and exists (
                  select 1 from reviews fan_review
                  join users fan on fan.id = fan_review.user_id and fan.deleted_at is null
                  where fan_review.song_id = :songId and fan_review.deleted_at is null
                    and fan_review.rating_half >= :minRatingHalf and fan_review.user_id <> :userId
                    and fan_review.user_id in (
                        select review.user_id from reviews review join songs liked on liked.id = review.song_id
                        where liked.itunes_artist_id = seed.itunes_artist_id and review.deleted_at is null
                          and review.rating_half >= :minRatingHalf
                        union
                        select judged.user_id from dig_feedback judged join songs liked on liked.id = judged.song_id
                        where liked.itunes_artist_id = seed.itunes_artist_id and judged.action = 'SAVE'))
            limit 1
            """, nativeQuery = true)
    Optional<Long> findFanSeedArtistId(@Param("userId") Long userId,
            @Param("seedItunesArtistId") Long seedItunesArtistId, @Param("songId") Long songId,
            @Param("minRatingHalf") int minRatingHalf);

    @Query(value = """
            select exists (
                select 1 from lists list
                join list_items item on item.list_id = list.id
                where list.id = :listId and list.is_private = false and list.deleted_at is null
                  and item.song_id = :songId)
            """, nativeQuery = true)
    boolean isSongInPublicList(@Param("listId") Long listId, @Param("songId") Long songId);
}
