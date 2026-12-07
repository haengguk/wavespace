package io.github.haengguk.wavespace.repositories;

import io.github.haengguk.wavespace.models.Song;
import io.github.haengguk.wavespace.models.SongLike;
import io.github.haengguk.wavespace.models.User;
import org.springframework.data.jpa.repository.EntityGraph;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.util.List;
import java.util.Optional;

public interface SongLikeRepository extends JpaRepository<SongLike, Long> {
    Optional<SongLike> findBySongAndUser(Song song, User user);

    boolean existsBySongIdAndUserId(Long songId, Long userId);

    void deleteBySongAndUser(Song song, User user);

    @EntityGraph(attributePaths = {"song"})
    List<SongLike> findByUserIdOrderByIdDesc(Long userId);

    long countBySongId(Long songId);

    @Query("select l.song.id from SongLike l where l.user.id = :userId order by l.song.id")
    List<Long> findSongIdsByUserId(@Param("userId") Long userId);

    @Modifying(flushAutomatically = true)
    @Query("delete from SongLike l where l.user.id = :userId")
    void deleteAllByUserId(@Param("userId") Long userId);

    @Modifying(flushAutomatically = true)
    @Query("delete from SongLike l where l.user.id = :userId and l.song.id = :songId")
    int deleteByUserIdAndSongId(@Param("userId") Long userId, @Param("songId") Long songId);
}
