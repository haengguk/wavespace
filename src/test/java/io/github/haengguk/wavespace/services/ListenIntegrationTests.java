package io.github.haengguk.wavespace.services;

import io.github.haengguk.wavespace.dto.AlbumReviewRequestDto;
import io.github.haengguk.wavespace.dto.AlbumStatusResponseDto;
import io.github.haengguk.wavespace.dto.DiaryEntryResponseDto;
import io.github.haengguk.wavespace.dto.ListenCreateResponseDto;
import io.github.haengguk.wavespace.dto.ListenLaterItemResponseDto;
import io.github.haengguk.wavespace.dto.ListenRequestDto;
import io.github.haengguk.wavespace.dto.ListenUpdateRequestDto;
import io.github.haengguk.wavespace.dto.ReviewRequestDto;
import io.github.haengguk.wavespace.dto.ReviewResponseDto;
import io.github.haengguk.wavespace.dto.ReviewUpdateRequestDto;
import io.github.haengguk.wavespace.dto.SongStatusResponseDto;
import io.github.haengguk.wavespace.exceptions.BusinessException;
import io.github.haengguk.wavespace.exceptions.ErrorCode;
import io.github.haengguk.wavespace.models.ReviewTargetType;
import io.github.haengguk.wavespace.models.User;
import io.github.haengguk.wavespace.repositories.ListenLaterRepository;
import io.github.haengguk.wavespace.repositories.ListenRepository;
import io.github.haengguk.wavespace.repositories.ReviewRepository;
import io.github.haengguk.wavespace.repositories.SongRepository;
import io.github.haengguk.wavespace.repositories.UserRepository;
import io.github.haengguk.wavespace.support.ItunesLookupStub;
import io.github.haengguk.wavespace.support.PostgreSqlIntegrationTest;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.data.domain.Page;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.context.bean.override.mockito.MockitoBean;

import java.math.BigDecimal;
import java.time.Clock;
import java.time.LocalDate;
import java.util.concurrent.atomic.AtomicLong;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

@PostgreSqlIntegrationTest
class ListenIntegrationTests {

    private static final AtomicLong SEQUENCE = new AtomicLong(System.nanoTime() % 1_000_000_000L);

    @Autowired
    private ListenService listenService;
    @Autowired
    private ListenLaterService listenLaterService;
    @Autowired
    private ReviewService reviewService;
    @Autowired
    private SongService songService;
    @Autowired
    private AlbumService albumService;
    @Autowired
    private UserService userService;
    @Autowired
    private ListenRepository listenRepository;
    @Autowired
    private ListenLaterRepository listenLaterRepository;
    @Autowired
    private ReviewRepository reviewRepository;
    @Autowired
    private SongRepository songRepository;
    @Autowired
    private UserRepository userRepository;
    @Autowired
    private JdbcTemplate jdbcTemplate;
    @Autowired
    private Clock clock;

    @MockitoBean
    private MusicSearchService musicSearchService;

    private User alice;
    private User bob;
    private LocalDate today;

    @BeforeEach
    void setUp() {
        clearData();
        ItunesLookupStub.stubAnyTrack(musicSearchService);
        ItunesLookupStub.stubAnyAlbum(musicSearchService);
        alice = newUser("listen-alice");
        bob = newUser("listen-bob");
        today = LocalDate.now(clock);
    }

    // 다른 테스트가 사용자·곡 행을 일괄 삭제할 수 있도록 이 테스트의 기록을 남기지 않음
    @AfterEach
    void tearDown() {
        clearData();
    }

    @Test
    void 기록을_남기면_곡이_저장되고_상태에_횟수와_마지막_날짜가_반영된다() {
        long trackId = nextId();

        ListenCreateResponseDto first = listenService.create(alice.getId(), song(trackId, today.minusDays(3), false));
        listenService.create(alice.getId(), song(trackId, today.minusDays(1), true));

        Long songId = first.listen().target().songId();
        assertThat(first.listen().target().itunesId()).isEqualTo(trackId);
        SongStatusResponseDto status = songService.getSongStatus(songId, alice.getId());
        assertThat(status.getListenCount()).isEqualTo(2);
        assertThat(status.getLastListenedOn()).isEqualTo(today.minusDays(1));
        assertThat(status.isListenLater()).isFalse();
        // 다른 사용자의 기록은 세지 않음
        assertThat(songService.getSongStatus(songId, bob.getId()).getListenCount()).isZero();
    }

    @Test
    void 같은_날_같은_곡은_409이고_다른_날과_다른_사용자는_허용한다() {
        long trackId = nextId();
        listenService.create(alice.getId(), song(trackId, today, false));

        assertThatThrownBy(() -> listenService.create(alice.getId(), song(trackId, today, true)))
                .isInstanceOfSatisfying(BusinessException.class,
                        e -> assertThat(e.getErrorCode()).isEqualTo(ErrorCode.CONFLICT));

        listenService.create(alice.getId(), song(trackId, today.minusDays(1), false));
        listenService.create(bob.getId(), song(trackId, today, false));
        assertThat(listenRepository.countByUserId(alice.getId())).isEqualTo(2);
        assertThat(listenRepository.countByUserId(bob.getId())).isEqualTo(1);
    }

    @Test
    void 앨범도_같은_날_중복은_409이고_상태에_반영된다() {
        long collectionId = nextId();
        ListenCreateResponseDto created = listenService.create(alice.getId(), album(collectionId, today, false));

        assertThatThrownBy(() -> listenService.create(alice.getId(), album(collectionId, today, false)))
                .isInstanceOfSatisfying(BusinessException.class,
                        e -> assertThat(e.getErrorCode()).isEqualTo(ErrorCode.CONFLICT));

        assertThat(created.listen().target().type()).isEqualTo(ReviewTargetType.ALBUM);
        AlbumStatusResponseDto status = albumService.getStatus(collectionId, alice.getId());
        assertThat(status.listenCount()).isEqualTo(1);
        assertThat(status.lastListenedOn()).isEqualTo(today);
        assertThat(status.listenLater()).isFalse();
    }

    @Test
    void 미래_날짜와_1900년_이전은_거절하고_아무것도_저장하지_않는다() {
        long trackId = nextId();

        assertThatThrownBy(() -> listenService.create(alice.getId(), song(trackId, today.plusDays(1), false)))
                .isInstanceOfSatisfying(BusinessException.class,
                        e -> assertThat(e.getErrorCode()).isEqualTo(ErrorCode.BAD_REQUEST));
        assertThatThrownBy(() -> listenService.create(alice.getId(),
                song(trackId, LocalDate.of(1899, 12, 31), false))).isInstanceOf(BusinessException.class);

        assertThat(listenRepository.countByUserId(alice.getId())).isZero();
        assertThat(songRepository.findByItunesTrackId(trackId)).isEmpty();
    }

    @Test
    void 나중에_듣기에_담긴_대상을_기록하면_목록에서_빠지고_응답에_표시한다() {
        long trackId = nextId();
        listenLaterService.add(alice.getId(), ReviewTargetType.SONG, trackId);
        assertThat(listenLaterService.getListenLater(alice.getId(), 0, 20).getTotalElements()).isEqualTo(1);

        ListenCreateResponseDto first = listenService.create(alice.getId(), song(trackId, today, false));
        ListenCreateResponseDto second = listenService.create(alice.getId(), song(trackId, today.minusDays(1), false));

        assertThat(first.removedFromListenLater()).isTrue();
        assertThat(second.removedFromListenLater()).isFalse();
        assertThat(listenLaterRepository.countByUserId(alice.getId())).isZero();
    }

    @Test
    void 나중에_듣기_담기와_빼기는_여러_번_해도_같은_결과다() {
        long trackId = nextId();
        long collectionId = nextId();

        listenLaterService.add(alice.getId(), ReviewTargetType.SONG, trackId);
        listenLaterService.add(alice.getId(), ReviewTargetType.SONG, trackId);
        listenLaterService.add(alice.getId(), ReviewTargetType.ALBUM, collectionId);
        listenLaterService.add(bob.getId(), ReviewTargetType.SONG, trackId);

        Page<ListenLaterItemResponseDto> page = listenLaterService.getListenLater(alice.getId(), 0, 20);
        assertThat(page.getTotalElements()).isEqualTo(2);
        // 최근에 담은 순서
        assertThat(page.getContent().get(0).target().type()).isEqualTo(ReviewTargetType.ALBUM);
        assertThat(page.getContent().get(1).target().itunesId()).isEqualTo(trackId);
        assertThat(albumService.getStatus(collectionId, alice.getId()).listenLater()).isTrue();

        listenLaterService.remove(alice.getId(), ReviewTargetType.SONG, trackId);
        listenLaterService.remove(alice.getId(), ReviewTargetType.SONG, trackId);
        // 저장된 적 없는 대상도 외부 조회 없이 성공
        listenLaterService.remove(alice.getId(), ReviewTargetType.SONG, nextId());
        listenLaterService.remove(alice.getId(), ReviewTargetType.ALBUM, nextId());

        assertThat(listenLaterRepository.countByUserId(alice.getId())).isEqualTo(1);
        assertThat(listenLaterRepository.countByUserId(bob.getId())).isEqualTo(1);
    }

    @Test
    void 리뷰에_날짜를_함께_보내면_같은_트랜잭션에서_기록하고_나중에_듣기에서_뺀다() {
        long trackId = nextId();
        listenLaterService.add(alice.getId(), ReviewTargetType.SONG, trackId);

        ReviewResponseDto review = reviewService.addReview(
                reviewRequest(trackId, 4, today.minusDays(2), true), alice.getId());

        Long songId = reviewRepository.findById(review.getId()).orElseThrow().getSong().getId();
        assertThat(listenRepository.existsByUserIdAndSongIdAndListenedOn(alice.getId(), songId, today.minusDays(2)))
                .isTrue();
        assertThat(listenRepository.countByUserId(alice.getId())).isEqualTo(1);
        assertThat(jdbcTemplate.queryForObject("SELECT relisten FROM listens WHERE user_id = ?", Boolean.class,
                alice.getId())).isTrue();
        assertThat(listenLaterRepository.countByUserId(alice.getId())).isZero();
        assertThat(review.isRemovedFromListenLater()).isTrue();
    }

    @Test
    void 날짜가_없는_리뷰는_기록을_만들지_않지만_나중에_듣기에서는_뺀다() {
        long trackId = nextId();
        long otherTrackId = nextId();
        listenLaterService.add(alice.getId(), ReviewTargetType.SONG, trackId);
        listenLaterService.add(alice.getId(), ReviewTargetType.SONG, otherTrackId);
        listenLaterService.add(bob.getId(), ReviewTargetType.SONG, trackId);

        ReviewResponseDto review = reviewService.addReview(reviewRequest(trackId, 3, null, false), alice.getId());

        assertThat(listenRepository.countByUserId(alice.getId())).isZero();
        assertThat(review.isRemovedFromListenLater()).isTrue();
        // 다른 곡과 다른 사람의 목록은 그대로
        assertThat(listenLaterService.getListenLater(alice.getId(), 0, 20).getContent())
                .extracting(item -> item.target().itunesId()).containsExactly(otherTrackId);
        assertThat(listenLaterRepository.countByUserId(bob.getId())).isEqualTo(1);
    }

    @Test
    void 담지_않은_곡을_평가하면_나중에_듣기에서_뺐다고_하지_않는다() {
        ReviewResponseDto review = reviewService.addReview(reviewRequest(nextId(), 3, null, false), alice.getId());

        assertThat(review.isRemovedFromListenLater()).isFalse();
    }

    @Test
    void 평가한_뒤_다시_담은_곡은_평가를_수정해도_나중에_듣기에_남는다() {
        long trackId = nextId();
        ReviewResponseDto review = reviewService.addReview(reviewRequest(trackId, 3, null, false), alice.getId());
        listenLaterService.add(alice.getId(), ReviewTargetType.SONG, trackId);
        ReviewUpdateRequestDto request = new ReviewUpdateRequestDto();
        request.setRating(BigDecimal.valueOf(5));

        ReviewResponseDto updated = reviewService.updateReview(review.getId(), request, alice.getId());

        assertThat(updated.isRemovedFromListenLater()).isFalse();
        assertThat(listenLaterRepository.countByUserId(alice.getId())).isEqualTo(1);
    }

    @Test
    void 날짜가_없는_앨범_리뷰도_나중에_듣기에서_뺀다() {
        long collectionId = nextId();
        listenLaterService.add(alice.getId(), ReviewTargetType.ALBUM, collectionId);
        AlbumReviewRequestDto request = new AlbumReviewRequestDto();
        request.setRating(new BigDecimal("4.0"));

        ReviewResponseDto review = reviewService.addAlbumReview(collectionId, request, alice.getId());

        assertThat(review.isRemovedFromListenLater()).isTrue();
        assertThat(listenRepository.countByUserId(alice.getId())).isZero();
        assertThat(albumService.getStatus(collectionId, alice.getId()).listenLater()).isFalse();
    }

    @Test
    void 같은_날_기록이_이미_있어도_리뷰는_성공하고_기록은_하나만_남는다() {
        long trackId = nextId();
        listenService.create(alice.getId(), song(trackId, today, false));

        ReviewResponseDto review = reviewService.addReview(reviewRequest(trackId, 5, today, true), alice.getId());

        assertThat(reviewRepository.findById(review.getId())).isPresent();
        assertThat(listenRepository.countByUserId(alice.getId())).isEqualTo(1);
        // 먼저 있던 기록은 덮어쓰지 않음
        assertThat(jdbcTemplate.queryForObject("SELECT relisten FROM listens WHERE user_id = ?", Boolean.class,
                alice.getId())).isFalse();
    }

    @Test
    void 리뷰의_날짜가_미래이면_400이고_리뷰도_저장되지_않는다() {
        long trackId = nextId();

        assertThatThrownBy(() -> reviewService.addReview(
                reviewRequest(trackId, 4, today.plusDays(1), false), alice.getId()))
                .isInstanceOfSatisfying(BusinessException.class,
                        e -> assertThat(e.getErrorCode()).isEqualTo(ErrorCode.BAD_REQUEST));

        assertThat(reviewRepository.findAll()).isEmpty();
        assertThat(listenRepository.countByUserId(alice.getId())).isZero();
    }

    @Test
    void 앨범_리뷰에도_날짜를_함께_기록한다() {
        long collectionId = nextId();
        AlbumReviewRequestDto request = new AlbumReviewRequestDto();
        request.setRating(new BigDecimal("4.5"));
        request.setComment("앨범 감상");
        request.setListenedOn(today);

        reviewService.addAlbumReview(collectionId, request, alice.getId());

        AlbumStatusResponseDto status = albumService.getStatus(collectionId, alice.getId());
        assertThat(status.reviewed()).isTrue();
        assertThat(status.listenCount()).isEqualTo(1);
        assertThat(status.lastListenedOn()).isEqualTo(today);
    }

    @Test
    void 기록한_사람만_수정하고_삭제할_수_있다() {
        long trackId = nextId();
        Long listenId = listenService.create(alice.getId(), song(trackId, today, false)).listen().id();

        assertThatThrownBy(() -> listenService.update(listenId, bob.getId(),
                new ListenUpdateRequestDto(today.minusDays(1), true)))
                .isInstanceOfSatisfying(BusinessException.class,
                        e -> assertThat(e.getErrorCode()).isEqualTo(ErrorCode.FORBIDDEN));
        assertThatThrownBy(() -> listenService.delete(listenId, bob.getId()))
                .isInstanceOfSatisfying(BusinessException.class,
                        e -> assertThat(e.getErrorCode()).isEqualTo(ErrorCode.FORBIDDEN));
        assertThat(listenRepository.findById(listenId)).isPresent();

        listenService.update(listenId, alice.getId(), new ListenUpdateRequestDto(today.minusDays(5), true));
        assertThat(listenRepository.findById(listenId).orElseThrow().getListenedOn()).isEqualTo(today.minusDays(5));

        listenService.delete(listenId, alice.getId());
        assertThat(listenRepository.findById(listenId)).isEmpty();
        assertThatThrownBy(() -> listenService.delete(listenId, alice.getId()))
                .isInstanceOfSatisfying(BusinessException.class,
                        e -> assertThat(e.getErrorCode()).isEqualTo(ErrorCode.NOT_FOUND));
    }

    @Test
    void 날짜를_같은_대상의_다른_기록과_겹치게_수정하면_409이다() {
        long trackId = nextId();
        Long first = listenService.create(alice.getId(), song(trackId, today, false)).listen().id();
        listenService.create(alice.getId(), song(trackId, today.minusDays(1), false));

        assertThatThrownBy(() -> listenService.update(first, alice.getId(),
                new ListenUpdateRequestDto(today.minusDays(1), false)))
                .isInstanceOfSatisfying(BusinessException.class,
                        e -> assertThat(e.getErrorCode()).isEqualTo(ErrorCode.CONFLICT));
        assertThat(listenRepository.findById(first).orElseThrow().getListenedOn()).isEqualTo(today);
    }

    @Test
    void 다이어리는_날짜_최신순이고_현재_리뷰_평점을_함께_준다() {
        long reviewedTrack = nextId();
        long plainTrack = nextId();
        long collectionId = nextId();
        listenService.create(alice.getId(), song(reviewedTrack, today.minusDays(4), false));
        listenService.create(alice.getId(), song(plainTrack, today.minusDays(2), false));
        listenService.create(alice.getId(), album(collectionId, today, false));
        listenService.create(alice.getId(), song(reviewedTrack, today.minusDays(1), true));
        ReviewResponseDto review = reviewService.addReview(
                reviewRequest(reviewedTrack, 4, null, false), alice.getId());

        Page<DiaryEntryResponseDto> diary = listenService.getDiary(alice.getId(), 0, 20);

        assertThat(diary.getContent()).extracting(DiaryEntryResponseDto::listenedOn)
                .containsExactly(today, today.minusDays(1), today.minusDays(2), today.minusDays(4));
        DiaryEntryResponseDto reviewedEntry = diary.getContent().get(1);
        assertThat(reviewedEntry.reviewId()).isEqualTo(review.getId());
        assertThat(reviewedEntry.rating()).isEqualByComparingTo("4");
        assertThat(reviewedEntry.hasReviewText()).isTrue();
        assertThat(diary.getContent().get(3).reviewId()).isEqualTo(review.getId());
        assertThat(diary.getContent().get(0).target().type()).isEqualTo(ReviewTargetType.ALBUM);
        assertThat(diary.getContent().get(0).reviewId()).isNull();
        assertThat(diary.getContent().get(2).rating()).isNull();
    }

    @Test
    void 없는_사용자의_다이어리와_나중에_듣기는_404이다() {
        assertThatThrownBy(() -> listenService.getDiary(-1L, 0, 20))
                .isInstanceOfSatisfying(BusinessException.class,
                        e -> assertThat(e.getErrorCode()).isEqualTo(ErrorCode.NOT_FOUND));
        assertThatThrownBy(() -> listenLaterService.getListenLater(-1L, 0, 20))
                .isInstanceOfSatisfying(BusinessException.class,
                        e -> assertThat(e.getErrorCode()).isEqualTo(ErrorCode.NOT_FOUND));
    }

    @Test
    void 프로필에_들은_기록_수와_나중에_듣기_수가_담긴다() {
        listenService.create(alice.getId(), song(nextId(), today, false));
        listenService.create(alice.getId(), album(nextId(), today, false));
        listenLaterService.add(alice.getId(), ReviewTargetType.SONG, nextId());

        assertThat(userService.getMyInfo(alice.getId()).getListenCount()).isEqualTo(2);
        assertThat(userService.getMyInfo(alice.getId()).getListenLaterCount()).isEqualTo(1);
        assertThat(userService.getPublicProfile(alice.getId(), bob.getId()).getListenCount()).isEqualTo(2);
        assertThat(userService.getPublicProfile(alice.getId(), null).getListenLaterCount()).isEqualTo(1);
    }

    private ListenRequestDto song(long trackId, LocalDate date, boolean relisten) {
        return new ListenRequestDto(ReviewTargetType.SONG, trackId, date, relisten);
    }

    private ListenRequestDto album(long collectionId, LocalDate date, boolean relisten) {
        return new ListenRequestDto(ReviewTargetType.ALBUM, collectionId, date, relisten);
    }

    private ReviewRequestDto reviewRequest(long trackId, int rating, LocalDate listenedOn, boolean relisten) {
        ReviewRequestDto request = new ReviewRequestDto();
        request.setItunesTrackId(trackId);
        request.setRating(BigDecimal.valueOf(rating));
        request.setComment("감상");
        request.setListenedOn(listenedOn);
        request.setRelisten(relisten);
        return request;
    }

    private long nextId() {
        return SEQUENCE.incrementAndGet();
    }

    private User newUser(String prefix) {
        return userRepository.save(new User(prefix + "-" + nextId(), "encoded"));
    }

    private void clearData() {
        jdbcTemplate.update("DELETE FROM notifications");
        jdbcTemplate.update("DELETE FROM review_comments");
        jdbcTemplate.update("DELETE FROM review_likes");
        jdbcTemplate.update("DELETE FROM activities");
        jdbcTemplate.update("DELETE FROM listens");
        jdbcTemplate.update("DELETE FROM listen_later");
        jdbcTemplate.update("DELETE FROM reviews");
    }
}
