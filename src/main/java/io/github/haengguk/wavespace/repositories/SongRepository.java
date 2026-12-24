package io.github.haengguk.wavespace.repositories;

import io.github.haengguk.wavespace.dto.GenreCountResponseDto;
import io.github.haengguk.wavespace.models.CatalogStatus;
import io.github.haengguk.wavespace.models.Song;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.JpaSpecificationExecutor;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import jakarta.persistence.LockModeType;

import java.util.Collection;
import java.util.List;
import java.util.Optional;

// 목록·검색·인기 조회는 스토어에 있는 곡(ACTIVE)만 돌려준다. 곡 상세와 내 리뷰 조회는 상태와 무관하게 읽는다.
public interface SongRepository extends JpaRepository<Song, Long>, JpaSpecificationExecutor<Song> {

    // 캐럴. 장르가 Pop이나 Rock인 곡도 있어 제목과 앨범까지 확인.
    // 조인 조건에 쓰면 곡 전체에 적용돼 느려지므로, 순위에 든 곡만 남긴 안쪽 조회에서 값으로 계산(OFFSET 0)
    String SEASONAL_TRACK = """
            (COALESCE(LOWER(track.genre) IN ('holiday', '홀리데이'), FALSE)
             OR LOWER(CONCAT_WS(' ', track.genre, track.title, track.album)) LIKE ANY (ARRAY[
                '%christmas%', '%santa claus%', '%rudolph%', '%크리스마스%', '%캐럴%', '%캐롤%'])) AS seasonal
            """;
    // 차트 곡의 순서. 한국 차트가 대부분 K-Pop이라 순위대로면 앞쪽이 한 장르로 채워짐.
    // 세 줄(1 한국 차트의 K-Pop·J-Pop, 2 한국 차트의 나머지, 3 해외 차트)에서 한 곡씩 번갈아 나오도록 줄마다 차례(turn)를 매기고,
    // 한 줄 안에서는 가수마다 한 곡씩 먼저. 12월에는 해외 차트 앞쪽이 캐럴뿐이라 캐럴은 제외
    String CHART_TURNS = """
            SELECT charted.version_key, charted.lane,
                   ROW_NUMBER() OVER (PARTITION BY charted.lane ORDER BY charted.artist_turn, charted.rank) AS turn
            FROM (SELECT entry.*, ROW_NUMBER() OVER (PARTITION BY entry.artist_id
                                                     ORDER BY entry.rank, entry.lane) AS artist_turn
                  FROM (SELECT DISTINCT ON (COALESCE(track.version_group_id, track.id))
                               COALESCE(track.version_group_id, track.id) AS version_key, chart.rank,
                               COALESCE(track.itunes_artist_id, -track.id) AS artist_id,
                               CASE WHEN chart.country <> 'KR' THEN 3
                                    WHEN LOWER(track.genre) IN ('k-pop', '케이팝', 'j-pop') THEN 1
                                    ELSE 2 END AS lane,
            """ + SEASONAL_TRACK + """
                        FROM chart_entries chart
                        JOIN songs track ON track.id = chart.song_id
                        WHERE chart.chart_type = 'SONGS'
                        ORDER BY COALESCE(track.version_group_id, track.id), chart.country <> 'KR', chart.rank
                        OFFSET 0) entry
                  WHERE NOT entry.seasonal) charted
            """;
    // 인기 곡 조회의 공통 앞부분. 장르 인기곡 순위는 차트에 거의 없는 재즈·클래식 같은 장르용.
    // 순위에 든 판과 목록에 보이는 판이 다를 수 있어 묶음 번호로 연결
    String POPULAR_SONGS = """
            SELECT song.*
            FROM songs song
            LEFT JOIN (
            """ + CHART_TURNS + """
            ) chart ON chart.version_key = COALESCE(song.version_group_id, song.id)
            LEFT JOIN (SELECT entry.version_key, MIN(entry.position) AS rank
                       FROM (SELECT COALESCE(track.version_group_id, track.id) AS version_key, genre_top.position,
            """ + SEASONAL_TRACK + """
                             FROM genre_top_tracks genre_top
                             JOIN songs track ON track.id = genre_top.song_id
                             OFFSET 0) entry
                       WHERE NOT entry.seasonal
                       GROUP BY entry.version_key) genre
                   ON genre.version_key = COALESCE(song.version_group_id, song.id)
            """;
    // 한 사람의 평가만으로 차트보다 앞서지 않도록 인기 곡으로 치는 최소 평가 수
    int MIN_POPULAR_RATINGS = 2;
    // 평가 수가 기준보다 적은 곡끼리는 차트 → 장르 인기곡 → 평가 순. 저장 순서가 먼저면 평가가 없을 때 마지막에 수집한 아티스트가 목록을 채움
    String POPULAR_ORDER = "ORDER BY CASE WHEN song.review_count >= " + MIN_POPULAR_RATINGS
            + " THEN song.review_count ELSE 0 END DESC, CASE WHEN song.review_count >= " + MIN_POPULAR_RATINGS
            + " THEN song.average_rating ELSE 0 END DESC, " + """
            chart.turn NULLS LAST, chart.lane, genre.rank NULLS LAST,
            song.review_count DESC, song.average_rating DESC, song.id DESC
            """;
    // 같은 곡의 판이 여럿이면 스토어에 있는 판 중 가장 먼저 저장된 판만 목록에 표시.
    // 평가 수와 평균이 모든 판에 똑같이 저장돼 있어, 거르지 않으면 같은 곡이 나란히 나옴
    String SHOWN_VERSION = """
            song.catalog_status = 'ACTIVE' AND NOT EXISTS (
                SELECT 1 FROM songs earlier
                WHERE earlier.version_group_id = song.version_group_id AND earlier.id < song.id
                  AND earlier.catalog_status = 'ACTIVE')
            """;
    String SHOWN_VERSION_JPQL = """
            song.catalogStatus = ACTIVE and not exists (
                select 1 from Song earlier
                where earlier.versionGroupId = song.versionGroupId and earlier.id < song.id
                  and earlier.catalogStatus = ACTIVE)
            """;
    // 묶음 번호별로 센 결과(rated.version_key)에 목록에 보일 판을 붙이는 조인. 스토어에 남은 판이 없으면 id가 NULL
    String SHOWN_VERSION_OF_KEY = """
            CROSS JOIN LATERAL (
                SELECT MIN(version.id) AS id FROM songs version
                WHERE (version.id = rated.version_key OR version.version_group_id = rated.version_key)
                  AND version.catalog_status = 'ACTIVE') shown
            """;
    // 삭제된 리뷰는 평가로 보지 않음. 같은 곡의 다른 판에 평가했어도 이미 평가한 곡
    String NOT_REVIEWED = """
            NOT EXISTS (SELECT 1 FROM reviews review
                        JOIN songs rated ON rated.id = review.song_id
                        WHERE COALESCE(rated.version_group_id, rated.id) = COALESCE(song.version_group_id, song.id)
                          AND review.user_id = :userId AND review.deleted_at IS NULL)
            """;

    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("select song from Song song where song.id = :id")
    Optional<Song> findByIdForUpdate(@Param("id") Long id);

    Page<Song> findByCatalogStatus(CatalogStatus status, Pageable pageable);

    @Query("select count(song) from Song song where " + SHOWN_VERSION_JPQL)
    long countShown();

    Page<Song> findByTitleContainingIgnoreCaseAndCatalogStatus(String title, CatalogStatus status, Pageable pageable);

    Page<Song> findByArtistContainingIgnoreCaseAndCatalogStatus(String artist, CatalogStatus status, Pageable pageable);

    Page<Song> findByGenreIgnoreCaseAndCatalogStatus(String genre, CatalogStatus status, Pageable pageable);

    // 장르 검색이 대소문자를 구분하지 않으므로 같은 기준으로 묶고, 표시 이름은 가장 앞선 표기 하나를 쓴다.
    @Query("""
            select new io.github.haengguk.wavespace.dto.GenreCountResponseDto(min(song.genre), count(song))
            from Song song
            where song.genre is not null and song.genre <> '' and song.catalogStatus = ACTIVE
            group by lower(song.genre)
            order by count(song) desc, min(song.genre)
            """)
    List<GenreCountResponseDto> findGenreCounts(Pageable pageable);

    @Query(value = POPULAR_SONGS + "WHERE LOWER(song.genre) IN (:genres) AND " + SHOWN_VERSION + POPULAR_ORDER,
            countQuery = "SELECT COUNT(*) FROM songs song WHERE LOWER(song.genre) IN (:genres) AND " + SHOWN_VERSION,
            nativeQuery = true)
    Page<Song> findPopularByGenres(@Param("genres") Collection<String> genres, Pageable pageable);

    @Query(value = POPULAR_SONGS + "WHERE " + SHOWN_VERSION + POPULAR_ORDER, nativeQuery = true)
    List<Song> findPopular(Pageable pageable);

    @Query(value = POPULAR_SONGS + "WHERE song.id NOT IN (:excludedIds) AND " + SHOWN_VERSION + POPULAR_ORDER,
            nativeQuery = true)
    List<Song> findPopularExcluding(@Param("excludedIds") Collection<Long> excludedIds, Pageable pageable);

    Optional<Song> findByItunesTrackId(Long itunesTrackId);

    boolean existsByArtistIgnoreCaseAndCatalogStatus(String artist, CatalogStatus status);

    List<Song> findByItunesTrackIdIn(List<Long> itunesTrackIds);

    List<Song> findByItunesArtistIdInAndCatalogStatus(Collection<Long> itunesArtistIds, CatalogStatus catalogStatus);

    @Query("select song from Song song where song.reviewCount >= :minReviews and " + SHOWN_VERSION_JPQL)
    List<Song> findShownByMinReviews(@Param("minReviews") int minReviews, Pageable pageable);

    @Query("select song from Song song where song.reviewCount > 0 and " + SHOWN_VERSION_JPQL)
    Page<Song> findShownReviewed(Pageable pageable);

    List<Song> findTop50ByArtistContainingIgnoreCaseAndCatalogStatusOrderByAverageRatingDescReviewCountDescIdAsc(
            String artist, CatalogStatus status);

    List<Song> findByArtistContainingIgnoreCaseAndReviewCountGreaterThanAndCatalogStatus(
            String artist, int reviewCount, CatalogStatus status);

    // 로그인 사용자가 이미 평가한 곡을 빼는 인기 곡 조회
    @Query(value = POPULAR_SONGS + "WHERE " + SHOWN_VERSION + " AND " + NOT_REVIEWED + POPULAR_ORDER,
            nativeQuery = true)
    List<Song> findPopularNotReviewedBy(@Param("userId") Long userId, Pageable pageable);

    @Query(value = "SELECT COUNT(*) FROM songs song WHERE " + SHOWN_VERSION + " AND " + NOT_REVIEWED,
            nativeQuery = true)
    long countNotReviewedBy(@Param("userId") Long userId);

    @Query(value = POPULAR_SONGS + "WHERE LOWER(song.genre) IN (:genres) AND " + SHOWN_VERSION + " AND " + NOT_REVIEWED
            + POPULAR_ORDER,
            countQuery = "SELECT COUNT(*) FROM songs song WHERE LOWER(song.genre) IN (:genres) AND " + SHOWN_VERSION
                    + " AND " + NOT_REVIEWED,
            nativeQuery = true)
    Page<Song> findPopularByGenresNotReviewedBy(@Param("genres") Collection<String> genres,
            @Param("userId") Long userId, Pageable pageable);

    @Query(value = POPULAR_SONGS + "WHERE song.id NOT IN (:excludedIds) AND " + SHOWN_VERSION + " AND " + NOT_REVIEWED
            + POPULAR_ORDER, nativeQuery = true)
    List<Song> findPopularExcludingNotReviewedBy(@Param("excludedIds") Collection<Long> excludedIds,
            @Param("userId") Long userId, Pageable pageable);

    // 곡에 적힌 가수 이름과 정확히 같은 곡이 가장 많은 iTunes 아티스트 ID 순서
    @Query("""
            select song.itunesArtistId from Song song
            where lower(song.artist) = lower(:name)
              and song.itunesArtistId is not null
              and song.catalogStatus = ACTIVE
            group by song.itunesArtistId
            order by count(song) desc, song.itunesArtistId
            """)
    List<Long> findArtistIdsByExactName(@Param("name") String name, Pageable pageable);

    // 아티스트마다 등록된 곡의 장르별 곡 수. 아티스트 행에 장르가 없어 곡으로 대신함
    @Query("""
            select song.itunesArtistId as itunesArtistId, song.genre as genre, count(song) as songCount
            from Song song
            where song.itunesArtistId in :itunesArtistIds
              and song.genre is not null
              and song.catalogStatus = ACTIVE
            group by song.itunesArtistId, song.genre
            """)
    List<ArtistGenreCount> countGenresByArtist(@Param("itunesArtistIds") Collection<Long> itunesArtistIds);

    interface ArtistGenreCount {
        Long getItunesArtistId();

        String getGenre();

        long getSongCount();
    }

    // 배치가 곡 행을 갱신할 때 사용자 쓰기(리뷰·좋아요 통계)와 엇갈려 덮어쓰지 않도록 id 순서로 잠근다.
    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("select song from Song song where song.itunesTrackId in :trackIds order by song.id")
    List<Song> findByItunesTrackIdInForUpdate(@Param("trackIds") Collection<Long> trackIds);

    // 확인한 적 없는 곡이 먼저, 그다음 확인한 지 오래된 곡 순서. 내린 곡과 iTunes ID가 없는 곡은 제외한다.
    @Query("""
            select song from Song song
            where song.itunesTrackId is not null and song.catalogStatus <> REMOVED
            order by song.metadataCheckedAt asc nulls first, song.id asc
            """)
    List<Song> findRevalidationCandidates(Pageable pageable);
}
