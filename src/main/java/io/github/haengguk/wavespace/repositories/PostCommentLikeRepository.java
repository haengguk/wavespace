package io.github.haengguk.wavespace.repositories;

import io.github.haengguk.wavespace.models.PostComment;
import io.github.haengguk.wavespace.models.PostCommentLike;
import io.github.haengguk.wavespace.models.User;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.util.Collection;
import java.util.List;
import java.util.Optional;

public interface PostCommentLikeRepository extends JpaRepository<PostCommentLike, Long> {
    Optional<PostCommentLike> findByUserAndPostComment(User user, PostComment postComment);

    boolean existsByUserAndPostComment(User user, PostComment postComment);

    long countByPostCommentId(Long postCommentId);

    @Query("select l.postComment.id from PostCommentLike l where l.user.id = :userId order by l.postComment.id")
    List<Long> findCommentIdsByUserId(@Param("userId") Long userId);

    @Query("select l.postComment.id from PostCommentLike l where l.user.id = :userId and l.postComment.id in :commentIds")
    List<Long> findLikedCommentIds(@Param("userId") Long userId, @Param("commentIds") Collection<Long> commentIds);

    @Modifying(flushAutomatically = true)
    @Query("delete from PostCommentLike l where l.user.id = :userId")
    void deleteAllByUserId(@Param("userId") Long userId);

    @Modifying(flushAutomatically = true)
    @Query("delete from PostCommentLike l where l.user.id = :userId and l.postComment.id = :commentId")
    int deleteByUserIdAndCommentId(@Param("userId") Long userId, @Param("commentId") Long commentId);
}
