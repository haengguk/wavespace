package io.github.haengguk.wavespace.repositories;

import io.github.haengguk.wavespace.models.Review;
import io.github.haengguk.wavespace.models.ReviewLike;
import io.github.haengguk.wavespace.models.User;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.util.Collection;
import java.util.List;
import java.util.Optional;

public interface ReviewLikeRepository extends JpaRepository<ReviewLike, Long> {
    Optional<ReviewLike> findByReviewAndUser(Review review, User user);

    boolean existsByReviewAndUser(Review review, User user);

    void deleteByReviewAndUser(Review review, User user);

    long countByReviewId(Long reviewId);

    @Query("select l.review.id from ReviewLike l where l.user.id = :userId order by l.review.id")
    List<Long> findReviewIdsByUserId(@Param("userId") Long userId);

    @Query("select l.review.id from ReviewLike l where l.user.id = :userId and l.review.id in :reviewIds")
    List<Long> findLikedReviewIds(@Param("userId") Long userId, @Param("reviewIds") Collection<Long> reviewIds);

    @Modifying(flushAutomatically = true)
    @Query("delete from ReviewLike l where l.user.id = :userId")
    void deleteAllByUserId(@Param("userId") Long userId);

    @Modifying(flushAutomatically = true)
    @Query("delete from ReviewLike l where l.user.id = :userId and l.review.id = :reviewId")
    int deleteByUserIdAndReviewId(@Param("userId") Long userId, @Param("reviewId") Long reviewId);
}
