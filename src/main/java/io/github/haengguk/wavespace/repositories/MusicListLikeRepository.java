package io.github.haengguk.wavespace.repositories;

import io.github.haengguk.wavespace.models.MusicList;
import io.github.haengguk.wavespace.models.MusicListLike;
import io.github.haengguk.wavespace.models.User;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.util.List;
import java.util.Optional;

public interface MusicListLikeRepository extends JpaRepository<MusicListLike, Long> {

    Optional<MusicListLike> findByUserAndList(User user, MusicList list);

    boolean existsByUserIdAndListId(Long userId, Long listId);

    long countByListId(Long listId);

    @Query("select l.list.id from MusicListLike l where l.user.id = :userId order by l.list.id")
    List<Long> findListIdsByUserId(@Param("userId") Long userId);

    @Modifying(flushAutomatically = true)
    @Query("delete from MusicListLike l where l.user.id = :userId")
    void deleteAllByUserId(@Param("userId") Long userId);

    @Modifying(flushAutomatically = true)
    @Query("delete from MusicListLike l where l.user.id = :userId and l.list.id = :listId")
    int deleteByUserIdAndListId(@Param("userId") Long userId, @Param("listId") Long listId);
}
