package io.github.haengguk.wavespace.models;

import org.junit.jupiter.api.Test;

import java.math.BigDecimal;

import static org.assertj.core.api.Assertions.assertThat;

class ContentEntityTests {

    @Test
    void 카운터는_0_아래로_내려가지_않는다() {
        Post post = new Post();
        Song song = new Song();

        post.decreaseLikeCount();
        post.decreaseCommentCount();
        song.decreaseLikeCount();

        assertThat(post.getLikeCount()).isZero();
        assertThat(post.getCommentCount()).isZero();
        assertThat(song.getLikeCount()).isZero();
    }

    @Test
    void 곡_통계는_소수점_첫째_자리로_반올림하고_리뷰가_없으면_0이다() {
        Song song = new Song();

        song.applyReviewStats(3, 14.0 / 3);
        assertThat(song.getReviewCount()).isEqualTo(3);
        assertThat(song.getAverageRating()).isEqualTo(4.7);

        song.applyReviewStats(0, null);
        assertThat(song.getReviewCount()).isZero();
        assertThat(song.getAverageRating()).isZero();
    }

    @Test
    void 작성자_확인은_작성자나_사용자가_없어도_안전하다() {
        User author = user(1L);
        Review review = new Review();
        review.setUser(author);

        assertThat(review.isWrittenBy(1L)).isTrue();
        assertThat(review.isWrittenBy(2L)).isFalse();
        assertThat(review.isWrittenBy(null)).isFalse();
        assertThat(new Review().isWrittenBy(author.getId())).isFalse();
    }

    @Test
    void 리뷰_수정_시각은_별점이나_제목이나_본문이_실제로_바뀔_때만_채워진다() {
        Review review = new Review();
        review.setRating(new BigDecimal("4.5"));
        review.setComment("처음 감상");

        review.update(new BigDecimal("4.5"), null, "처음 감상");
        assertThat(review.getUpdatedAt()).isNull();

        review.update(new BigDecimal("4.5"), " ", "처음 감상");
        assertThat(review.getUpdatedAt()).isNull();

        review.update(new BigDecimal("4.5"), null, "바뀐 감상");
        assertThat(review.getUpdatedAt()).isNotNull();
        assertThat(review.getComment()).isEqualTo("바뀐 감상");

        Review ratingChanged = new Review();
        ratingChanged.setRating(new BigDecimal("4.5"));
        ratingChanged.update(new BigDecimal("3"), null, null);
        assertThat(ratingChanged.getUpdatedAt()).isNotNull();
        assertThat(ratingChanged.getRating()).isEqualByComparingTo("3");

        Review headlineChanged = new Review();
        headlineChanged.setRating(new BigDecimal("4.5"));
        headlineChanged.update(new BigDecimal("4.5"), "새 제목", null);
        assertThat(headlineChanged.getUpdatedAt()).isNotNull();
        assertThat(headlineChanged.getHeadline()).isEqualTo("새 제목");
    }

    @Test
    void 리뷰_댓글_수는_0_아래로_내려가지_않는다() {
        Review review = new Review();

        review.decreaseCommentCount();
        assertThat(review.getCommentCount()).isZero();

        review.increaseCommentCount();
        review.increaseCommentCount();
        review.decreaseCommentCount();
        assertThat(review.getCommentCount()).isEqualTo(1);
    }

    @Test
    void 수정은_본문만_바꾸고_카운터와_삭제_상태는_유지한다() {
        Post post = new Post();
        post.increaseLikeCount();

        post.update("새 제목", "새 내용");

        assertThat(post.getTitle()).isEqualTo("새 제목");
        assertThat(post.getContent()).isEqualTo("새 내용");
        assertThat(post.getLikeCount()).isEqualTo(1);
        assertThat(post.getDeletedAt()).isNull();
    }

    private User user(Long id) {
        User user = new User("user-" + id, "password");
        user.setId(id);
        return user;
    }
}
