package io.github.haengguk.wavespace.repositories;

import io.github.haengguk.wavespace.models.ProfilePick;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.util.List;

public interface ProfilePickRepository extends JpaRepository<ProfilePick, Long> {

    @Query("""
            select p from ProfilePick p
            left join fetch p.song
            left join fetch p.album
            where p.user.id = :userId
            order by p.position asc
            """)
    List<ProfilePick> findByUserIdWithTarget(@Param("userId") Long userId);

    @Modifying(flushAutomatically = true)
    @Query("delete from ProfilePick p where p.user.id = :userId")
    void deleteAllByUserId(@Param("userId") Long userId);
}
