package io.github.haengguk.wavespace.repositories;

import io.github.haengguk.wavespace.models.Review;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.domain.Slice;
import org.springframework.data.jpa.repository.EntityGraph;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import jakarta.persistence.LockModeType;

import java.util.Collection;
import java.util.List;
import java.util.Optional;

// 삭제 표시된 리뷰는 조회 메서드마다 deletedAt 조건으로 제외한다.
public interface ReviewRepository extends JpaRepository<Review, Long> {

    // 글 있는 리뷰 판정. 제목·본문 중 하나라도 공백 아닌 글자가 있으면 글 있음(프론트 hasReviewText와 같은 기준)
    String HAS_TEXT = """
            (review.headline is not null and trim(review.headline) <> ''
              or review.comment is not null and trim(review.comment) <> '')""";

    // 여러 사람의 글이 섞이는 목록에서 한 사람이 하루에 쓴 글 리뷰를 펼쳐 두는 수. 나머지는 마지막 글 아래에 접음
    int SHOWN_WRITTEN_PER_DAY = 3;

    // 신고 관리 미리보기. 삭제된 리뷰도 포함하고 작성자·대상을 함께 읽어 N+1 방지
    @Query("select r from Review r join fetch r.user left join fetch r.song left join fetch r.album left join fetch r.artist where r.id in :ids")
    List<Review> findForReportPreview(@Param("ids") Collection<Long> ids);
    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("select review from Review review where review.id = :id and review.deletedAt is null")
    Optional<Review> findByIdForUpdate(@Param("id") Long id);

    Optional<Review> findByIdAndDeletedAtIsNull(Long id);

    boolean existsByIdAndDeletedAtIsNull(Long id);

    // 상세 화면은 작성자·대상을 모두 쓰므로 한 번에 조회
    @EntityGraph(attributePaths = {"user", "song", "album", "artist"})
    Optional<Review> findDetailByIdAndDeletedAtIsNull(Long id);

    @EntityGraph(attributePaths = {"user", "song", "album", "artist"})
    List<Review> findByIdInAndDeletedAtIsNull(Collection<Long> ids);

    // 사용자마다 최근 리뷰 상위 limit건의 id. 표지가 보이는 곡만 대상. Song.visibleImageUrl의 내려간 곡 이미지 숨김 규칙과 짝이므로 함께 변경.
    @Query(value = """
            SELECT ranked.id FROM (
                SELECT r.id,
                       ROW_NUMBER() OVER (PARTITION BY r.user_id ORDER BY r.created_at DESC, r.id DESC) AS rn
                FROM reviews r JOIN songs s ON s.id = r.song_id
                WHERE r.user_id IN (:userIds) AND r.deleted_at IS NULL
                  AND s.catalog_status = 'ACTIVE' AND s.image_url IS NOT NULL
            ) ranked
            WHERE ranked.rn <= :limit
            """, nativeQuery = true)
    List<Long> findRecentCoverReviewIds(@Param("userIds") Collection<Long> userIds, @Param("limit") int limit);

    // 별점만 남긴 평가는 홈의 리뷰 목록에서 빈 카드가 되므로 글 있는 리뷰만
    @EntityGraph(attributePaths = {"user", "song", "album", "artist"})
    @Query("select review from Review review where review.deletedAt is null and " + HAS_TEXT)
    Page<Review> findWrittenReviews(Pageable pageable);

    @EntityGraph(attributePaths = {"user", "song", "album", "artist"})
    Page<Review> findBySongIdInAndDeletedAtIsNull(Collection<Long> songIds, Pageable pageable);

    // 곡 상세 리뷰 탭. songIds는 같은 곡의 모든 판. 개수는 요약 통계가 주므로 count 쿼리 없이 한 건 더 읽어 다음 페이지 여부만 판단
    @EntityGraph(attributePaths = {"user", "song", "album", "artist"})
    Slice<Review> findSliceBySongIdInAndDeletedAtIsNull(Collection<Long> songIds, Pageable pageable);

    // 별점 분포 필터. 별점 열은 인덱스에 없어 곡 인덱스를 정렬 순서대로 읽으며 거름
    @EntityGraph(attributePaths = {"user", "song", "album", "artist"})
    Slice<Review> findSliceBySongIdInAndRatingHalfAndDeletedAtIsNull(Collection<Long> songIds, byte ratingHalf,
            Pageable pageable);

    @EntityGraph(attributePaths = {"user", "song", "album", "artist"})
    @Query("select review from Review review where review.song.id in :songIds and review.deletedAt is null and "
            + HAS_TEXT)
    Slice<Review> findWrittenSliceBySongIds(@Param("songIds") Collection<Long> songIds, Pageable pageable);

    @EntityGraph(attributePaths = {"user", "song", "album", "artist"})
    @Query("select review from Review review where review.song.id in :songIds and review.ratingHalf = :ratingHalf"
            + " and review.deletedAt is null and " + HAS_TEXT)
    Slice<Review> findWrittenSliceBySongIdsAndRatingHalf(@Param("songIds") Collection<Long> songIds,
            @Param("ratingHalf") byte ratingHalf, Pageable pageable);

    @EntityGraph(attributePaths = {"user", "song", "album", "artist"})
    Page<Review> findByUserIdAndDeletedAtIsNull(Long userId, Pageable pageable);

    // 평가 기록의 종류 필터. 대상 판정은 Review.getSubjectType과 같은 규칙
    @EntityGraph(attributePaths = {"user", "song", "album", "artist"})
    Page<Review> findByUserIdAndDeletedAtIsNullAndAlbumIsNullAndArtistIsNull(Long userId, Pageable pageable);

    @EntityGraph(attributePaths = {"user", "song", "album", "artist"})
    Page<Review> findByUserIdAndDeletedAtIsNullAndAlbumIsNotNull(Long userId, Pageable pageable);

    @EntityGraph(attributePaths = {"user", "song", "album", "artist"})
    Page<Review> findByUserIdAndDeletedAtIsNullAndArtistIsNotNull(Long userId, Pageable pageable);

    // 위 평가 기록 조회의 글 있는 리뷰판. 종류 판정 규칙 동일
    @EntityGraph(attributePaths = {"user", "song", "album", "artist"})
    @Query("select review from Review review where review.user.id = :userId and review.deletedAt is null and "
            + HAS_TEXT)
    Page<Review> findWrittenByUserId(@Param("userId") Long userId, Pageable pageable);

    @EntityGraph(attributePaths = {"user", "song", "album", "artist"})
    @Query("select review from Review review where review.user.id = :userId and review.deletedAt is null"
            + " and review.album is null and review.artist is null and " + HAS_TEXT)
    Page<Review> findWrittenSongReviewsByUserId(@Param("userId") Long userId, Pageable pageable);

    @EntityGraph(attributePaths = {"user", "song", "album", "artist"})
    @Query("select review from Review review where review.user.id = :userId and review.deletedAt is null"
            + " and review.album is not null and " + HAS_TEXT)
    Page<Review> findWrittenAlbumReviewsByUserId(@Param("userId") Long userId, Pageable pageable);

    @EntityGraph(attributePaths = {"user", "song", "album", "artist"})
    @Query("select review from Review review where review.user.id = :userId and review.deletedAt is null"
            + " and review.artist is not null and " + HAS_TEXT)
    Page<Review> findWrittenArtistReviewsByUserId(@Param("userId") Long userId, Pageable pageable);

    long countByUserIdAndDeletedAtIsNull(Long userId);

    @Query("select count(review) from Review review where review.user.id = :userId and review.deletedAt is null and "
            + HAS_TEXT)
    long countWrittenByUserId(@Param("userId") Long userId);

    @Query("""
            select new io.github.haengguk.wavespace.repositories.UserCount(review.user.id, count(review))
            from Review review
            where review.user.id in :userIds and review.deletedAt is null
            group by review.user.id
            """)
    List<UserCount> countLiveByUserIds(@Param("userIds") Collection<Long> userIds);

    boolean existsBySongIdInAndUserIdAndDeletedAtIsNull(Collection<Long> songIds, Long userId);

    // 디깅 친구 평가 출처 확인. ratingHalf 이상인 삭제되지 않은 곡 리뷰
    boolean existsBySongIdAndUserIdAndRatingHalfGreaterThanEqualAndDeletedAtIsNull(Long songId, Long userId,
            byte ratingHalf);

    boolean existsByAlbumIdAndUserIdAndDeletedAtIsNull(Long albumId, Long userId);

    @EntityGraph(attributePaths = {"user", "song", "album", "artist"})
    Page<Review> findByAlbumIdAndDeletedAtIsNull(Long albumId, Pageable pageable);

    @EntityGraph(attributePaths = {"user", "song", "album", "artist"})
    Page<Review> findByAlbumIdAndRatingHalfAndDeletedAtIsNull(Long albumId, byte ratingHalf, Pageable pageable);

    @EntityGraph(attributePaths = {"user", "song", "album", "artist"})
    @Query("select review from Review review where review.album.id = :albumId and review.deletedAt is null and "
            + HAS_TEXT)
    Page<Review> findWrittenByAlbumId(@Param("albumId") Long albumId, Pageable pageable);

    @EntityGraph(attributePaths = {"user", "song", "album", "artist"})
    @Query("select review from Review review where review.album.id = :albumId and review.ratingHalf = :ratingHalf"
            + " and review.deletedAt is null and " + HAS_TEXT)
    Page<Review> findWrittenByAlbumIdAndRatingHalf(@Param("albumId") Long albumId,
            @Param("ratingHalf") byte ratingHalf, Pageable pageable);

    @EntityGraph(attributePaths = {"user", "song", "album", "artist"})
    Optional<Review> findByAlbumIdAndUserIdAndDeletedAtIsNull(Long albumId, Long userId);

    @EntityGraph(attributePaths = {"user", "song", "album", "artist"})
    Optional<Review> findBySongIdInAndUserIdAndDeletedAtIsNull(Collection<Long> songIds, Long userId);

    @EntityGraph(attributePaths = {"user", "song", "album", "artist"})
    List<Review> findByUserIdAndDeletedAtIsNullOrderByCreatedAtDesc(Long userId);

    @EntityGraph(attributePaths = {"user", "song", "album", "artist"})
    @Query("select review from Review review where review.user.id = :userId and review.deletedAt is null and "
            + HAS_TEXT + " order by review.createdAt desc")
    List<Review> findWrittenByUserIdOrderByCreatedAtDesc(@Param("userId") Long userId);

    @Query("""
            select new io.github.haengguk.wavespace.repositories.ReviewStats(count(review), avg(review.ratingHalf))
            from Review review
            where review.song.id in :songIds and review.deletedAt is null
            """)
    ReviewStats findStatsBySongIds(@Param("songIds") Collection<Long> songIds);

    @Query("select count(review) from Review review where review.song.id in :songIds and review.deletedAt is null and "
            + HAS_TEXT)
    long countWrittenBySongIds(@Param("songIds") Collection<Long> songIds);

    @Query("""
            select new io.github.haengguk.wavespace.repositories.RatingCount(review.ratingHalf, count(review))
            from Review review
            where review.song.id in :songIds and review.deletedAt is null
            group by review.ratingHalf
            """)
    List<RatingCount> countRatingsBySongIds(@Param("songIds") Collection<Long> songIds);

    @Query("""
            select new io.github.haengguk.wavespace.repositories.ReviewStats(count(review), avg(review.ratingHalf))
            from Review review
            where review.album.id = :albumId and review.deletedAt is null
            """)
    ReviewStats findStatsByAlbumId(@Param("albumId") Long albumId);

    @Query("select count(review) from Review review where review.album.id = :albumId and review.deletedAt is null"
            + " and " + HAS_TEXT)
    long countWrittenByAlbumId(@Param("albumId") Long albumId);

    @Query("""
            select new io.github.haengguk.wavespace.repositories.RatingCount(review.ratingHalf, count(review))
            from Review review
            where review.album.id = :albumId and review.deletedAt is null
            group by review.ratingHalf
            """)
    List<RatingCount> countRatingsByAlbumId(@Param("albumId") Long albumId);

    boolean existsByArtistIdAndUserIdAndDeletedAtIsNull(Long artistId, Long userId);

    @EntityGraph(attributePaths = {"user", "song", "album", "artist"})
    Optional<Review> findByArtistIdAndUserIdAndDeletedAtIsNull(Long artistId, Long userId);

    // 아티스트 리뷰 탭. 별점만 남긴 평가는 빈 카드가 되므로 글 있는 리뷰만
    @EntityGraph(attributePaths = {"user", "song", "album", "artist"})
    @Query("select review from Review review where review.artist.id = :artistId and review.deletedAt is null and "
            + HAS_TEXT)
    Page<Review> findWrittenByArtistId(@Param("artistId") Long artistId, Pageable pageable);

    @EntityGraph(attributePaths = {"user", "song", "album", "artist"})
    @Query("select review from Review review where review.artist.id = :artistId and review.ratingHalf = :ratingHalf"
            + " and review.deletedAt is null and " + HAS_TEXT)
    Page<Review> findWrittenByArtistIdAndRatingHalf(@Param("artistId") Long artistId,
            @Param("ratingHalf") byte ratingHalf, Pageable pageable);

    @Query("select count(review) from Review review where review.artist.id = :artistId and review.deletedAt is null"
            + " and " + HAS_TEXT)
    long countWrittenByArtistId(@Param("artistId") Long artistId);

    // 최근에 평가된 대상부터. 같은 대상은 가장 최근 평가로 한 번만 세고, 곡·앨범은 스토어에 있는 것만
    // 같은 곡의 다른 판에 남긴 평가도 한 곡으로 세고, 스토어에 있는 판 중 가장 먼저 저장된 판을 표시
    @Query(value = """
            SELECT shown.id
            FROM (SELECT COALESCE(song.version_group_id, song.id) AS version_key, MAX(review.created_at) AS reviewed_at
                  FROM reviews review
                  JOIN songs song ON song.id = review.song_id
                  WHERE review.deleted_at IS NULL
                  GROUP BY COALESCE(song.version_group_id, song.id)) rated
            """ + SongRepository.SHOWN_VERSION_OF_KEY + """
            WHERE shown.id IS NOT NULL
            ORDER BY rated.reviewed_at DESC, shown.id DESC
            """, nativeQuery = true)
    List<Long> findRecentlyReviewedSongIds(Pageable pageable);

    @Query("""
            select review.album.id from Review review
            where review.deletedAt is null and review.album.catalogStatus = ACTIVE
            group by review.album.id
            order by max(review.createdAt) desc, review.album.id desc
            """)
    List<Long> findRecentlyReviewedAlbumIds(Pageable pageable);

    @Query("""
            select review.artist.id from Review review
            where review.deletedAt is null and review.artist is not null
            group by review.artist.id
            order by max(review.createdAt) desc, review.artist.id desc
            """)
    List<Long> findRecentlyReviewedArtistIds(Pageable pageable);

    // 아티스트 평가는 아티스트 행에 저장하지 않고 idx_reviews_artist_id로 바로 셈
    @Query("""
            select new io.github.haengguk.wavespace.repositories.ReviewStats(count(review), avg(review.ratingHalf))
            from Review review
            where review.artist.id = :artistId and review.deletedAt is null
            """)
    ReviewStats findStatsByArtistId(@Param("artistId") Long artistId);

    // 비슷한 아티스트 목록처럼 여러 아티스트를 한 번에 셈
    @Query("""
            select new io.github.haengguk.wavespace.repositories.ArtistReviewStats(
                review.artist.id, count(review), avg(review.ratingHalf))
            from Review review
            where review.artist.id in :artistIds and review.deletedAt is null
            group by review.artist.id
            """)
    List<ArtistReviewStats> findStatsByArtistIds(@Param("artistIds") Collection<Long> artistIds);

    @Query("""
            select new io.github.haengguk.wavespace.repositories.RatingCount(review.ratingHalf, count(review))
            from Review review
            where review.artist.id = :artistId and review.deletedAt is null
            group by review.ratingHalf
            """)
    List<RatingCount> countRatingsByArtistId(@Param("artistId") Long artistId);

    // 다이어리 한 페이지의 곡·앨범에 대한 사용자의 현재 리뷰. 제목·본문은 읽지 않고 글 있음 여부만 확인
    @Query("select new io.github.haengguk.wavespace.repositories.ListenedReview("
            + "review.song.id, review.id, review.ratingHalf, case when " + HAS_TEXT + " then true else false end)"
            + " from Review review"
            + " where review.user.id = :userId and review.song.id in :songIds and review.deletedAt is null")
    List<ListenedReview> findListenedBySongIds(@Param("userId") Long userId, @Param("songIds") Collection<Long> songIds);

    @Query("select new io.github.haengguk.wavespace.repositories.ListenedReview("
            + "review.album.id, review.id, review.ratingHalf, case when " + HAS_TEXT + " then true else false end)"
            + " from Review review"
            + " where review.user.id = :userId and review.album.id in :albumIds and review.deletedAt is null")
    List<ListenedReview> findListenedByAlbumIds(@Param("userId") Long userId, @Param("albumIds") Collection<Long> albumIds);

    // 프로필 리뷰 수·리뷰 탭 목록과 같은 기준이 되도록 곡·앨범·아티스트 리뷰 모두 집계
    @Query("""
            select new io.github.haengguk.wavespace.repositories.RatingCount(review.ratingHalf, count(review))
            from Review review
            where review.user.id = :userId and review.deletedAt is null
            group by review.ratingHalf
            """)
    List<RatingCount> countRatingsByUserId(@Param("userId") Long userId);
}
