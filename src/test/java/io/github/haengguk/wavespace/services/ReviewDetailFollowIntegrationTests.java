package io.github.haengguk.wavespace.services;

import io.github.haengguk.wavespace.dto.ReviewDetailResponseDto;
import io.github.haengguk.wavespace.dto.ReviewRequestDto;
import io.github.haengguk.wavespace.models.User;
import io.github.haengguk.wavespace.repositories.UserRepository;
import io.github.haengguk.wavespace.support.ItunesLookupStub;
import io.github.haengguk.wavespace.support.PostgreSqlIntegrationTest;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.transaction.support.TransactionTemplate;

import java.math.BigDecimal;
import java.util.concurrent.atomic.AtomicLong;

import static org.assertj.core.api.Assertions.assertThat;

// 리뷰 상세의 작성자 팔로우 여부는 조회한 회원 기준
@PostgreSqlIntegrationTest
class ReviewDetailFollowIntegrationTests {

    private static final AtomicLong SEQUENCE = new AtomicLong(System.nanoTime());

    @Autowired
    private ReviewService reviewService;
    @Autowired
    private FollowService followService;
    @Autowired
    private UserRepository userRepository;
    @Autowired
    private TransactionTemplate transactionTemplate;

    @MockitoBean
    private MusicSearchService musicSearchService;

    private User author;
    private User viewer;
    private long reviewId;

    @BeforeEach
    void setUp() {
        ItunesLookupStub.stubAnyTrack(musicSearchService);
        author = newUser("rf-author");
        viewer = newUser("rf-viewer");
        ReviewRequestDto request = new ReviewRequestDto();
        request.setItunesTrackId(SEQUENCE.incrementAndGet());
        request.setRating(new BigDecimal("4"));
        request.setComment("감상");
        reviewId = reviewService.addReview(request, author.getId()).getId();
    }

    @Test
    void 작성자를_팔로우한_회원에게만_팔로우_중으로_내려간다() {
        assertThat(authorSeenBy(viewer.getId()).followedByMe()).isFalse();

        followService.follow(viewer.getId(), author.getId());

        assertThat(authorSeenBy(viewer.getId()).followedByMe()).isTrue();
        assertThat(authorSeenBy(newUser("rf-other").getId()).followedByMe()).isFalse();
        assertThat(authorSeenBy(author.getId()).followedByMe()).isFalse();
        assertThat(authorSeenBy(null).followedByMe()).isFalse();

        followService.unfollow(viewer.getId(), author.getId());

        assertThat(authorSeenBy(viewer.getId()).followedByMe()).isFalse();
    }

    @Test
    void 탈퇴한_작성자는_남은_팔로우_행이_있어도_팔로우_중이_아니다() {
        followService.follow(viewer.getId(), author.getId());
        transactionTemplate.executeWithoutResult(status ->
                userRepository.findById(author.getId()).orElseThrow().withdraw("unusable"));

        ReviewDetailResponseDto.Author seen = authorSeenBy(viewer.getId());

        assertThat(seen.username()).isEqualTo(User.WITHDRAWN_DISPLAY_NAME);
        assertThat(seen.followedByMe()).isFalse();
    }

    private ReviewDetailResponseDto.Author authorSeenBy(Long viewerId) {
        return reviewService.getReviewDetail(reviewId, viewerId).author();
    }

    private User newUser(String prefix) {
        return userRepository.save(new User(prefix + "-" + SEQUENCE.incrementAndGet(), "encoded"));
    }
}
