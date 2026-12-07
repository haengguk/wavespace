package io.github.haengguk.wavespace.repositories;

import io.github.haengguk.wavespace.models.Post;
import io.github.haengguk.wavespace.models.PostLike;
import io.github.haengguk.wavespace.models.User;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.util.Collection;
import java.util.List;
import java.util.Optional;

public interface PostLikeRepository extends JpaRepository<PostLike, Long> {
    Optional<PostLike> findByUserAndPost(User user, Post post);

    boolean existsByUserAndPost(User user, Post post);

    long countByPostId(Long postId);

    @Query("select l.post.id from PostLike l where l.user.id = :userId order by l.post.id")
    List<Long> findPostIdsByUserId(@Param("userId") Long userId);

    @Query("select l.post.id from PostLike l where l.user.id = :userId and l.post.id in :postIds")
    List<Long> findLikedPostIds(@Param("userId") Long userId, @Param("postIds") Collection<Long> postIds);

    @Modifying(flushAutomatically = true)
    @Query("delete from PostLike l where l.user.id = :userId")
    void deleteAllByUserId(@Param("userId") Long userId);

    @Modifying(flushAutomatically = true)
    @Query("delete from PostLike l where l.user.id = :userId and l.post.id = :postId")
    int deleteByUserIdAndPostId(@Param("userId") Long userId, @Param("postId") Long postId);
}
