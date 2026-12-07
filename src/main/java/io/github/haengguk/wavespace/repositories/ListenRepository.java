package io.github.haengguk.wavespace.repositories;

import io.github.haengguk.wavespace.models.Listen;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.EntityGraph;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.time.LocalDate;
import java.time.LocalDateTime;
import java.util.Optional;

public interface ListenRepository extends JpaRepository<Listen, Long> {

    @EntityGraph(attributePaths = {"user", "song", "album"})
    Optional<Listen> findDetailById(Long id);

    boolean existsByUserIdAndSongIdAndListenedOn(Long userId, Long songId, LocalDate listenedOn);

    boolean existsByUserIdAndAlbumIdAndListenedOn(Long userId, Long albumId, LocalDate listenedOn);

    long countByUserId(Long userId);

    // 다이어리는 날짜 내림차순, 같은 날은 나중에 남긴 순. 곡과 앨범은 한 번에 함께 읽음
    @Query(value = """
            select l from Listen l
            left join fetch l.song
            left join fetch l.album
            where l.user.id = :userId
            order by l.listenedOn desc, l.id desc
            """,
            countQuery = "select count(l) from Listen l where l.user.id = :userId")
    Page<Listen> findDiaryPage(@Param("userId") Long userId, Pageable pageable);

    @Query("""
            select new io.github.haengguk.wavespace.repositories.ListenStats(count(l), max(l.listenedOn))
            from Listen l
            where l.user.id = :userId and l.song.id = :songId
            """)
    ListenStats findStatsBySong(@Param("userId") Long userId, @Param("songId") Long songId);

    @Query("""
            select new io.github.haengguk.wavespace.repositories.ListenStats(count(l), max(l.listenedOn))
            from Listen l
            where l.user.id = :userId and l.album.id = :albumId
            """)
    ListenStats findStatsByAlbum(@Param("userId") Long userId, @Param("albumId") Long albumId);

    // 리뷰와 함께 남기는 기록은 같은 날 기록이 동시에 들어와도 리뷰 트랜잭션이 중단되지 않도록 충돌 무시. 파라미터 타입 추론 실패를 피하려고 값마다 형변환
    @Modifying(flushAutomatically = true)
    @Query(value = """
            insert into listens (user_id, song_id, listened_on, relisten, created_at)
            values (cast(:userId as bigint), cast(:songId as bigint), cast(:listenedOn as date),
                    cast(:relisten as boolean), cast(:createdAt as timestamp))
            on conflict (user_id, song_id, listened_on) where song_id is not null do nothing
            """, nativeQuery = true)
    int insertSongIfAbsent(@Param("userId") Long userId, @Param("songId") Long songId,
            @Param("listenedOn") LocalDate listenedOn, @Param("relisten") boolean relisten,
            @Param("createdAt") LocalDateTime createdAt);

    @Modifying(flushAutomatically = true)
    @Query(value = """
            insert into listens (user_id, album_id, listened_on, relisten, created_at)
            values (cast(:userId as bigint), cast(:albumId as bigint), cast(:listenedOn as date),
                    cast(:relisten as boolean), cast(:createdAt as timestamp))
            on conflict (user_id, album_id, listened_on) where album_id is not null do nothing
            """, nativeQuery = true)
    int insertAlbumIfAbsent(@Param("userId") Long userId, @Param("albumId") Long albumId,
            @Param("listenedOn") LocalDate listenedOn, @Param("relisten") boolean relisten,
            @Param("createdAt") LocalDateTime createdAt);

    @Modifying(flushAutomatically = true)
    @Query("delete from Listen l where l.user.id = :userId")
    void deleteAllByUserId(@Param("userId") Long userId);
}
