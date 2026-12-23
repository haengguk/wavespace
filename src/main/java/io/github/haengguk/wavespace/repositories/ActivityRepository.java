package io.github.haengguk.wavespace.repositories;

import io.github.haengguk.wavespace.models.Activity;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.time.LocalDateTime;
import java.util.Collection;
import java.util.List;

public interface ActivityRepository extends JpaRepository<Activity, Long> {

    // 홈 피드·프로필 최근 활동은 평가만. 글·리스트 활동은 기록만 남기고 내보내지 않음.
    // 삭제된 리뷰와 탈퇴한 작성자는 limit 전에 거름. 자바에서 빼면 페이지가 비는 문제 방지.
    String VISIBLE = """
            a.actor.deletedAt is null
            and a.id < :cursor
            and a.type = REVIEW
            and exists (select 1 from Review r where r.id = a.review.id and r.deletedAt is null)
            """;

    String LATEST_FIRST = " order by a.id desc";

    // 같은 사람이 같은 날짜에 별점만 준 평가가 이만큼이면 피드에서 한 줄로 묶음
    int MIN_GROUPED_RATINGS = 3;

    String SAME_DAY_RATING = """
            other.actor.id = a.actor.id
            and other.type = REVIEW
            and cast(other.createdAt as LocalDate) = cast(a.createdAt as LocalDate)
            and review.deletedAt is null
            and not\s""" + ReviewRepository.HAS_TEXT;

    // 글이 있는 리뷰는 모두 남기고, 별점만 준 평가는 묶음에서 가장 최근 하나만 남김
    String RATINGS_GROUPED = """
            and (exists (select 1 from Review review where review.id = a.review.id and\s""" + ReviewRepository.HAS_TEXT + """
            )
            or not exists (select 1 from Activity other join other.review review where other.id > a.id and\s""" + SAME_DAY_RATING + """
            )
            or (select count(other.id) from Activity other join other.review review where\s""" + SAME_DAY_RATING + ") < "
            + MIN_GROUPED_RATINGS + ")";

    @Query("""
            select a from Activity a join fetch a.actor
            where a.actor.id in (select f.followee.id from Follow f where f.follower.id = :viewerId)
            and\s""" + VISIBLE + RATINGS_GROUPED + LATEST_FIRST)
    List<Activity> findFeed(@Param("viewerId") Long viewerId, @Param("cursor") Long cursor, Pageable pageable);

    @Query("""
            select a from Activity a join fetch a.actor
            where\s""" + VISIBLE + RATINGS_GROUPED + LATEST_FIRST)
    List<Activity> findAllVisible(@Param("cursor") Long cursor, Pageable pageable);

    @Query("""
            select a from Activity a join fetch a.actor
            where a.actor.id = :userId
            and\s""" + VISIBLE + LATEST_FIRST)
    List<Activity> findByActor(@Param("userId") Long userId, @Param("cursor") Long cursor, Pageable pageable);

    // 묶음 하나를 펼친 목록
    @Query("""
            select a from Activity a join fetch a.actor
            where a.actor.id = :actorId
            and a.createdAt >= :from and a.createdAt < :to
            and exists (select 1 from Review review where review.id = a.review.id and not\s""" + ReviewRepository.HAS_TEXT + """
            )
            and\s""" + VISIBLE + LATEST_FIRST)
    List<Activity> findRatings(@Param("actorId") Long actorId, @Param("from") LocalDateTime from,
            @Param("to") LocalDateTime to, @Param("cursor") Long cursor, Pageable pageable);

    // 피드 한 페이지의 별점만 준 평가마다 그날의 총 개수와 최근 것 몇 개. 활동 수와 무관하게 한 번에 조회
    @Query(value = """
            select latest.id as latestId, member.id as activityId, member.review_id as reviewId,
                   member.total as total, member.albums as albums, member.artists as artists
            from activities latest
            cross join lateral (
                select a.id, a.review_id, count(*) over () as total,
                       count(review.album_id) over () as albums, count(review.artist_id) over () as artists
                from activities a join reviews review on review.id = a.review_id
                where a.actor_id = latest.actor_id
                  and a.type = 'REVIEW'
                  and cast(a.created_at as date) = cast(latest.created_at as date)
                  and review.deleted_at is null
                  and not\s""" + ReviewRepository.HAS_TEXT + """
                order by a.id desc
                limit :limit
            ) member
            where latest.id in (:ids)
              and exists (select 1 from reviews review where review.id = latest.review_id and not\s"""
            + ReviewRepository.HAS_TEXT + """
            )
            order by latest.id desc, member.id desc
            """, nativeQuery = true)
    List<GroupedRatingRow> findGroupedRatings(@Param("ids") Collection<Long> ids, @Param("limit") int limit);

    interface GroupedRatingRow {
        Long getLatestId();

        Long getActivityId();

        Long getReviewId();

        long getTotal();

        long getAlbums();

        long getArtists();
    }
}
