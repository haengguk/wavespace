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

    @Query(value = """
            select song from Song song
            where lower(song.genre) in :genres and song.catalogStatus = ACTIVE
            order by song.reviewCount desc, song.averageRating desc, song.id desc
            """,
            countQuery = "select count(song) from Song song where lower(song.genre) in :genres and song.catalogStatus = ACTIVE")
    Page<Song> findPopularByGenres(@Param("genres") Collection<String> genres, Pageable pageable);

    @Query("""
            select song from Song song
            where song.catalogStatus = ACTIVE
            order by song.reviewCount desc, song.averageRating desc, song.id desc
            """)
    List<Song> findPopular(Pageable pageable);

    @Query("""
            select song from Song song
            where song.id not in :excludedIds and song.catalogStatus = ACTIVE
            order by song.reviewCount desc, song.averageRating desc, song.id desc
            """)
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

    // 로그인 사용자가 이미 평가한 곡을 빼는 인기 곡 조회. 삭제된 리뷰는 평가로 보지 않는다.
    @Query("""
            select song from Song song
            where song.catalogStatus = ACTIVE
              and not exists (
                select 1 from Review review
                where review.song = song and review.user.id = :userId and review.deletedAt is null)
            order by song.reviewCount desc, song.averageRating desc, song.id desc
            """)
    List<Song> findPopularNotReviewedBy(@Param("userId") Long userId, Pageable pageable);

    @Query("""
            select count(song) from Song song
            where song.catalogStatus = ACTIVE
              and not exists (
                select 1 from Review review
                where review.song = song and review.user.id = :userId and review.deletedAt is null)
            """)
    long countNotReviewedBy(@Param("userId") Long userId);

    @Query(value = """
            select song from Song song
            where lower(song.genre) in :genres
              and song.catalogStatus = ACTIVE
              and not exists (
                select 1 from Review review
                where review.song = song and review.user.id = :userId and review.deletedAt is null)
            order by song.reviewCount desc, song.averageRating desc, song.id desc
            """,
            countQuery = """
            select count(song) from Song song
            where lower(song.genre) in :genres
              and song.catalogStatus = ACTIVE
              and not exists (
                select 1 from Review review
                where review.song = song and review.user.id = :userId and review.deletedAt is null)
            """)
    Page<Song> findPopularByGenresNotReviewedBy(@Param("genres") Collection<String> genres,
            @Param("userId") Long userId, Pageable pageable);

    @Query("""
            select song from Song song
            where song.id not in :excludedIds
              and song.catalogStatus = ACTIVE
              and not exists (
                select 1 from Review review
                where review.song = song and review.user.id = :userId and review.deletedAt is null)
            order by song.reviewCount desc, song.averageRating desc, song.id desc
            """)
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
