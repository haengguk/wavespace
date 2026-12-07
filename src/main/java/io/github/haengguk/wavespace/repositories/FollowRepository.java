package io.github.haengguk.wavespace.repositories;

import io.github.haengguk.wavespace.models.Follow;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.util.Collection;
import java.util.List;

// 탈퇴 처리와 겹친 요청이 남긴 행도 조회에서 탈퇴자를 거름. 목록과 개수의 일치 유지.
public interface FollowRepository extends JpaRepository<Follow, Long> {

    boolean existsByFollowerIdAndFolloweeId(Long followerId, Long followeeId);

    @Modifying(flushAutomatically = true)
    @Query("delete from Follow f where f.follower.id = :followerId and f.followee.id = :followeeId")
    int deleteByFollowerIdAndFolloweeId(@Param("followerId") Long followerId, @Param("followeeId") Long followeeId);

    @Modifying(flushAutomatically = true)
    @Query("delete from Follow f where f.follower.id = :userId or f.followee.id = :userId")
    void deleteAllByUserId(@Param("userId") Long userId);

    @Query("select count(f) from Follow f where f.followee.id = :userId and f.follower.deletedAt is null")
    long countFollowers(@Param("userId") Long userId);

    @Query("select count(f) from Follow f where f.follower.id = :userId and f.followee.deletedAt is null")
    long countFollowing(@Param("userId") Long userId);

    @Query("""
            select new io.github.haengguk.wavespace.repositories.UserCount(f.followee.id, count(f))
            from Follow f
            where f.followee.id in :userIds and f.follower.deletedAt is null
            group by f.followee.id
            """)
    List<UserCount> countFollowersByUserIds(@Param("userIds") Collection<Long> userIds);

    @Query(value = """
            select f from Follow f join fetch f.follower follower
            where f.followee.id = :userId and follower.deletedAt is null
            order by f.createdAt desc, f.id desc
            """,
            countQuery = "select count(f) from Follow f where f.followee.id = :userId and f.follower.deletedAt is null")
    Page<Follow> findFollowers(@Param("userId") Long userId, Pageable pageable);

    @Query(value = """
            select f from Follow f join fetch f.followee followee
            where f.follower.id = :userId and followee.deletedAt is null
            order by f.createdAt desc, f.id desc
            """,
            countQuery = "select count(f) from Follow f where f.follower.id = :userId and f.followee.deletedAt is null")
    Page<Follow> findFollowing(@Param("userId") Long userId, Pageable pageable);

    @Query("select f.followee.id from Follow f where f.follower.id = :viewerId and f.followee.id in :userIds")
    List<Long> findFollowedUserIds(@Param("viewerId") Long viewerId, @Param("userIds") Collection<Long> userIds);
}
