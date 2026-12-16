package io.github.haengguk.wavespace.repositories;

import io.github.haengguk.wavespace.dto.GenreCountResponseDto;
import io.github.haengguk.wavespace.models.CatalogStatus;
import io.github.haengguk.wavespace.models.Song;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import jakarta.persistence.LockModeType;

import java.util.Collection;
import java.util.List;
import java.util.Optional;

// 목록·검색·인기 조회는 스토어에 있는 곡(ACTIVE)만 돌려준다. 곡 상세와 내 리뷰 조회는 상태와 무관하게 읽는다.
public interface SongRepository extends JpaRepository<Song, Long> {

    // 인기 곡 조회의 공통 앞부분. 국내 차트가 먼저, 해외 차트가 다음(국가마다 100위까지).
    // 장르 인기곡 순위는 차트에 거의 없는 재즈·클래식 같은 장르용
    String POPULAR_SONGS = """
            SELECT song.*
            FROM songs song
            LEFT JOIN (SELECT entry.song_id,
                              MIN(CASE WHEN entry.country = 'KR' THEN 0 ELSE 1000 END + entry.rank) AS rank
                       FROM chart_entries entry
                       WHERE entry.chart_type = 'SONGS'
                       GROUP BY entry.song_id) chart ON chart.song_id = song.id
            LEFT JOIN (SELECT genre_top.song_id, MIN(genre_top.position) AS rank
                       FROM genre_top_tracks genre_top
                       GROUP BY genre_top.song_id) genre ON genre.song_id = song.id
            """;
    // 평가가 같은 곡끼리는 차트 → 장르 인기곡 순. 저장 순서가 먼저면 평가가 없을 때 마지막에 수집한 아티스트가 목록을 채움
    String POPULAR_ORDER = """
            ORDER BY song.review_count DESC, song.average_rating DESC, chart.rank NULLS LAST, genre.rank NULLS LAST,
                     song.id DESC
            """;
    // 삭제된 리뷰는 평가로 보지 않음
    String NOT_REVIEWED = """
            NOT EXISTS (SELECT 1 FROM reviews review
                        WHERE review.song_id = song.id AND review.user_id = :userId AND review.deleted_at IS NULL)
            """;
    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("select song from Song song where song.id = :id")
    Optional<Song> findByIdForUpdate(@Param("id") Long id);

    Page<Song> findByCatalogStatus(CatalogStatus status, Pageable pageable);

    long countByCatalogStatus(CatalogStatus status);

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

    @Query(value = POPULAR_SONGS + """
            WHERE LOWER(song.genre) IN (:genres) AND song.catalog_status = 'ACTIVE'
            """ + POPULAR_ORDER, countQuery = """
            SELECT COUNT(*) FROM songs song
            WHERE LOWER(song.genre) IN (:genres) AND song.catalog_status = 'ACTIVE'
            """, nativeQuery = true)
    Page<Song> findPopularByGenres(@Param("genres") Collection<String> genres, Pageable pageable);

    @Query(value = POPULAR_SONGS + """
            WHERE song.catalog_status = 'ACTIVE'
            """ + POPULAR_ORDER, nativeQuery = true)
    List<Song> findPopular(Pageable pageable);

    @Query(value = POPULAR_SONGS + """
            WHERE song.id NOT IN (:excludedIds) AND song.catalog_status = 'ACTIVE'
            """ + POPULAR_ORDER, nativeQuery = true)
    List<Song> findPopularExcluding(@Param("excludedIds") Collection<Long> excludedIds, Pageable pageable);

    Optional<Song> findByItunesTrackId(Long itunesTrackId);

    boolean existsByArtistIgnoreCaseAndCatalogStatus(String artist, CatalogStatus status);

    List<Song> findByItunesTrackIdIn(List<Long> itunesTrackIds);

    List<Song> findByItunesArtistIdInAndCatalogStatus(Collection<Long> itunesArtistIds, CatalogStatus catalogStatus);

    Page<Song> findByReviewCountGreaterThanAndCatalogStatus(int count, CatalogStatus status, Pageable pageable);

    List<Song> findTop50ByArtistContainingIgnoreCaseAndCatalogStatusOrderByAverageRatingDescReviewCountDescIdAsc(
            String artist, CatalogStatus status);

    List<Song> findByArtistContainingIgnoreCaseAndReviewCountGreaterThanAndCatalogStatus(
            String artist, int reviewCount, CatalogStatus status);

    // 로그인 사용자가 이미 평가한 곡을 빼는 인기 곡 조회
    @Query(value = POPULAR_SONGS + """
            WHERE song.catalog_status = 'ACTIVE' AND
            """ + NOT_REVIEWED + POPULAR_ORDER, nativeQuery = true)
    List<Song> findPopularNotReviewedBy(@Param("userId") Long userId, Pageable pageable);

    @Query("""
            select count(song) from Song song
            where song.catalogStatus = ACTIVE
              and not exists (
                select 1 from Review review
                where review.song = song and review.user.id = :userId and review.deletedAt is null)
            """)
    long countNotReviewedBy(@Param("userId") Long userId);

    @Query(value = POPULAR_SONGS + """
            WHERE LOWER(song.genre) IN (:genres) AND song.catalog_status = 'ACTIVE' AND
            """ + NOT_REVIEWED + POPULAR_ORDER, countQuery = """
            SELECT COUNT(*) FROM songs song
            WHERE LOWER(song.genre) IN (:genres) AND song.catalog_status = 'ACTIVE' AND
            """ + NOT_REVIEWED, nativeQuery = true)
    Page<Song> findPopularByGenresNotReviewedBy(@Param("genres") Collection<String> genres,
            @Param("userId") Long userId, Pageable pageable);

    @Query(value = POPULAR_SONGS + """
            WHERE song.id NOT IN (:excludedIds) AND song.catalog_status = 'ACTIVE' AND
            """ + NOT_REVIEWED + POPULAR_ORDER, nativeQuery = true)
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
