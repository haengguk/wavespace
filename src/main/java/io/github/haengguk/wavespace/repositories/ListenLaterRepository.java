package io.github.haengguk.wavespace.repositories;

import io.github.haengguk.wavespace.models.ListenLater;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.time.LocalDateTime;
import java.util.Collection;
import java.util.List;

public interface ListenLaterRepository extends JpaRepository<ListenLater, Long> {

    boolean existsBySongIdAndUserId(Long songId, Long userId);

    boolean existsByAlbumIdAndUserId(Long albumId, Long userId);

    boolean existsByArtistIdAndUserId(Long artistId, Long userId);

    long countByUserId(Long userId);

    @Query("select l.song.id from ListenLater l where l.user.id = :userId and l.song.id in :songIds")
    List<Long> findSongIdsByUserIdAndSongIdIn(@Param("userId") Long userId,
            @Param("songIds") Collection<Long> songIds);

    // 곡·앨범·아티스트는 한 번에 함께 읽음. 최근 담은 순
    @Query(value = """
            select l from ListenLater l
            left join fetch l.song
            left join fetch l.album
            left join fetch l.artist
            where l.user.id = :userId
            order by l.createdAt desc, l.id desc
            """,
            countQuery = "select count(l) from ListenLater l where l.user.id = :userId")
    Page<ListenLater> findPageByUserId(@Param("userId") Long userId, Pageable pageable);

    // 동시에 같은 대상을 담아도 유니크 충돌로 트랜잭션이 중단되지 않도록 충돌은 무시. 파라미터 타입 추론 실패를 피하려고 값마다 형변환
    @Modifying(flushAutomatically = true)
    @Query(value = """
            insert into listen_later (user_id, song_id, created_at)
            values (cast(:userId as bigint), cast(:songId as bigint), cast(:createdAt as timestamp))
            on conflict (user_id, song_id) where song_id is not null do nothing
            """, nativeQuery = true)
    int insertSongIfAbsent(@Param("userId") Long userId, @Param("songId") Long songId,
            @Param("createdAt") LocalDateTime createdAt);

    @Modifying(flushAutomatically = true)
    @Query(value = """
            insert into listen_later (user_id, album_id, created_at)
            values (cast(:userId as bigint), cast(:albumId as bigint), cast(:createdAt as timestamp))
            on conflict (user_id, album_id) where album_id is not null do nothing
            """, nativeQuery = true)
    int insertAlbumIfAbsent(@Param("userId") Long userId, @Param("albumId") Long albumId,
            @Param("createdAt") LocalDateTime createdAt);

    @Modifying(flushAutomatically = true)
    @Query(value = """
            insert into listen_later (user_id, artist_id, created_at)
            values (cast(:userId as bigint), cast(:artistId as bigint), cast(:createdAt as timestamp))
            on conflict (user_id, artist_id) where artist_id is not null do nothing
            """, nativeQuery = true)
    int insertArtistIfAbsent(@Param("userId") Long userId, @Param("artistId") Long artistId,
            @Param("createdAt") LocalDateTime createdAt);

    @Modifying(flushAutomatically = true)
    @Query("delete from ListenLater l where l.user.id = :userId and l.song.id = :songId")
    int deleteByUserIdAndSongId(@Param("userId") Long userId, @Param("songId") Long songId);

    @Modifying(flushAutomatically = true)
    @Query("delete from ListenLater l where l.user.id = :userId and l.album.id = :albumId")
    int deleteByUserIdAndAlbumId(@Param("userId") Long userId, @Param("albumId") Long albumId);

    @Modifying(flushAutomatically = true)
    @Query("delete from ListenLater l where l.user.id = :userId and l.artist.id = :artistId")
    int deleteByUserIdAndArtistId(@Param("userId") Long userId, @Param("artistId") Long artistId);

    @Modifying(flushAutomatically = true)
    @Query("delete from ListenLater l where l.user.id = :userId")
    void deleteAllByUserId(@Param("userId") Long userId);
}
