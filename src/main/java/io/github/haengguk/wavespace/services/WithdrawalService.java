package io.github.haengguk.wavespace.services;

import io.github.haengguk.wavespace.exceptions.BusinessException;
import io.github.haengguk.wavespace.exceptions.ErrorCode;
import io.github.haengguk.wavespace.media.MediaDeleteRequested;
import io.github.haengguk.wavespace.models.MusicList;
import io.github.haengguk.wavespace.models.Post;
import io.github.haengguk.wavespace.models.PostComment;
import io.github.haengguk.wavespace.models.Review;
import io.github.haengguk.wavespace.models.Song;
import io.github.haengguk.wavespace.models.User;
import io.github.haengguk.wavespace.repositories.DigFeedbackRepository;
import io.github.haengguk.wavespace.repositories.ListenLaterRepository;
import io.github.haengguk.wavespace.repositories.ListenRepository;
import io.github.haengguk.wavespace.repositories.FollowRepository;
import io.github.haengguk.wavespace.repositories.MusicListLikeRepository;
import io.github.haengguk.wavespace.repositories.MusicListRepository;
import io.github.haengguk.wavespace.repositories.PostCommentLikeRepository;
import io.github.haengguk.wavespace.repositories.PostCommentRepository;
import io.github.haengguk.wavespace.repositories.PostLikeRepository;
import io.github.haengguk.wavespace.repositories.PostRepository;
import io.github.haengguk.wavespace.repositories.ProfilePickRepository;
import io.github.haengguk.wavespace.repositories.ReviewLikeRepository;
import io.github.haengguk.wavespace.repositories.ReviewRepository;
import io.github.haengguk.wavespace.repositories.SongLikeRepository;
import io.github.haengguk.wavespace.repositories.SongRepository;
import io.github.haengguk.wavespace.repositories.TasteMatchRepository;
import io.github.haengguk.wavespace.repositories.UserDailyVisitRepository;
import io.github.haengguk.wavespace.repositories.UserIdentityRepository;
import io.github.haengguk.wavespace.repositories.UserRepository;
import io.github.haengguk.wavespace.repositories.WeeklyDigRepository;
import org.springframework.context.ApplicationEventPublisher;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.List;
import java.util.Optional;
import java.util.UUID;
import java.util.function.Consumer;
import java.util.function.Function;
import java.util.function.Predicate;

@Service
public class WithdrawalService {

    private final UserRepository userRepository;
    private final UserIdentityRepository userIdentityRepository;
    private final PasswordEncoder passwordEncoder;
    private final SongRepository songRepository;
    private final ReviewRepository reviewRepository;
    private final PostRepository postRepository;
    private final PostCommentRepository postCommentRepository;
    private final SongLikeRepository songLikeRepository;
    private final ReviewLikeRepository reviewLikeRepository;
    private final PostLikeRepository postLikeRepository;
    private final PostCommentLikeRepository postCommentLikeRepository;
    private final ListenRepository listenRepository;
    private final ListenLaterRepository listenLaterRepository;
    private final FollowRepository followRepository;
    private final ProfilePickRepository profilePickRepository;
    private final MusicListRepository musicListRepository;
    private final MusicListLikeRepository musicListLikeRepository;
    private final DigFeedbackRepository digFeedbackRepository;
    private final WeeklyDigRepository weeklyDigRepository;
    private final TasteMatchRepository tasteMatchRepository;
    private final UserDailyVisitRepository userDailyVisitRepository;
    private final NotificationService notificationService;
    private final RefreshTokenService refreshTokenService;
    private final EmailTokenService emailTokenService;
    private final ApplicationEventPublisher eventPublisher;
    private final SensitiveActionGuard sensitiveActionGuard;

    public WithdrawalService(
            UserRepository userRepository,
            UserIdentityRepository userIdentityRepository,
            PasswordEncoder passwordEncoder,
            SongRepository songRepository,
            ReviewRepository reviewRepository,
            PostRepository postRepository,
            PostCommentRepository postCommentRepository,
            SongLikeRepository songLikeRepository,
            ReviewLikeRepository reviewLikeRepository,
            PostLikeRepository postLikeRepository,
            PostCommentLikeRepository postCommentLikeRepository,
            ListenRepository listenRepository,
            ListenLaterRepository listenLaterRepository,
            FollowRepository followRepository,
            ProfilePickRepository profilePickRepository,
            MusicListRepository musicListRepository,
            MusicListLikeRepository musicListLikeRepository,
            DigFeedbackRepository digFeedbackRepository,
            WeeklyDigRepository weeklyDigRepository,
            TasteMatchRepository tasteMatchRepository,
            UserDailyVisitRepository userDailyVisitRepository,
            NotificationService notificationService,
            RefreshTokenService refreshTokenService,
            EmailTokenService emailTokenService,
            ApplicationEventPublisher eventPublisher,
            SensitiveActionGuard sensitiveActionGuard) {
        this.userRepository = userRepository;
        this.userIdentityRepository = userIdentityRepository;
        this.passwordEncoder = passwordEncoder;
        this.songRepository = songRepository;
        this.reviewRepository = reviewRepository;
        this.postRepository = postRepository;
        this.postCommentRepository = postCommentRepository;
        this.songLikeRepository = songLikeRepository;
        this.reviewLikeRepository = reviewLikeRepository;
        this.postLikeRepository = postLikeRepository;
        this.postCommentLikeRepository = postCommentLikeRepository;
        this.listenRepository = listenRepository;
        this.listenLaterRepository = listenLaterRepository;
        this.followRepository = followRepository;
        this.profilePickRepository = profilePickRepository;
        this.musicListRepository = musicListRepository;
        this.musicListLikeRepository = musicListLikeRepository;
        this.digFeedbackRepository = digFeedbackRepository;
        this.weeklyDigRepository = weeklyDigRepository;
        this.tasteMatchRepository = tasteMatchRepository;
        this.userDailyVisitRepository = userDailyVisitRepository;
        this.notificationService = notificationService;
        this.refreshTokenService = refreshTokenService;
        this.emailTokenService = emailTokenService;
        this.eventPublisher = eventPublisher;
        this.sensitiveActionGuard = sensitiveActionGuard;
    }

    // 곡 통계 정합성을 위해 작성한 리뷰·게시글·댓글은 유지하고 "탈퇴한 사용자"로 표시
    @Transactional
    public void withdraw(Long userId, String currentPassword) {
        // 같은 회원의 사진 교체와 겹쳐도 지울 사진 키를 놓치지 않도록 회원 행 잠금
        User user = userRepository.findByIdForUpdate(userId)
                .filter(found -> !found.isWithdrawn())
                .orElseThrow(() -> new BusinessException(ErrorCode.NOT_FOUND, "사용자를 찾을 수 없습니다."));

        sensitiveActionGuard.confirm(user, currentPassword);

        // 대상 행 id 오름차순 잠금 후 실제 삭제된 좋아요만 카운터 차감, 동시 탈퇴 요청에도 한 번만 반영
        undoLikes(songLikeRepository.findSongIdsByUserId(userId), songRepository::findByIdForUpdate,
                songId -> songLikeRepository.deleteByUserIdAndSongId(userId, songId) > 0, Song::decreaseLikeCount);
        undoLikes(reviewLikeRepository.findReviewIdsByUserId(userId), reviewRepository::findByIdForUpdate,
                reviewId -> reviewLikeRepository.deleteByUserIdAndReviewId(userId, reviewId) > 0,
                Review::decreaseLikeCount);
        undoLikes(postLikeRepository.findPostIdsByUserId(userId), postRepository::findByIdForUpdate,
                postId -> postLikeRepository.deleteByUserIdAndPostId(userId, postId) > 0, Post::decreaseLikeCount);
        undoLikes(postCommentLikeRepository.findCommentIdsByUserId(userId), postCommentRepository::findByIdForUpdate,
                commentId -> postCommentLikeRepository.deleteByUserIdAndCommentId(userId, commentId) > 0,
                PostComment::decreaseLikeCount);
        undoLikes(musicListLikeRepository.findListIdsByUserId(userId), musicListRepository::findByIdForUpdate,
                listId -> musicListLikeRepository.deleteByUserIdAndListId(userId, listId) > 0,
                MusicList::decreaseLikeCount);

        songLikeRepository.deleteAllByUserId(userId);
        reviewLikeRepository.deleteAllByUserId(userId);
        postLikeRepository.deleteAllByUserId(userId);
        postCommentLikeRepository.deleteAllByUserId(userId);
        musicListLikeRepository.deleteAllByUserId(userId);
        // 들은 기록과 나중에 듣기는 개인 기록이라 소프트 삭제 없이 모두 삭제
        listenRepository.deleteAllByUserId(userId);
        listenLaterRepository.deleteAllByUserId(userId);
        // 디깅 판단도 개인 기록이라 삭제. 남이 탈퇴자를 거쳐 발견한 기록은 남기고 출처만 비움
        digFeedbackRepository.deleteAllByUserId(userId);
        digFeedbackRepository.clearViaUser(userId);
        // 주간 디깅 묶음도 개인 기록이라 삭제(항목은 연쇄 삭제). 남의 묶음 근거에 적힌 탈퇴자는 비움
        weeklyDigRepository.deleteAllByUserId(userId);
        weeklyDigRepository.clearViaUser(userId);
        // 탈퇴자가 낀 취향 이웃 줄은 양쪽 모두 삭제. 다음 계산부터는 리뷰가 빠져 다시 생기지 않음
        tasteMatchRepository.deleteNeighborsOf(userId);
        // 탈퇴자는 팔로워·팔로잉 어느 쪽에서도 보이지 않도록 양쪽 관계 삭제
        followRepository.deleteAllByUserId(userId);
        profilePickRepository.deleteAllByUserId(userId);
        // 남긴 글로 누구인지 이어질 수 있어 통계용으로도 남기지 않음
        userDailyVisitRepository.deleteAllByUserId(userId);
        notificationService.removeAllOf(userId);
        refreshTokenService.revokeAll(userId);
        // 탈퇴 뒤에는 인증·재설정 링크가 남지 않도록 토큰 삭제. 이메일 주소는 user.withdraw에서 비움
        emailTokenService.deleteAllOf(userId);
        // 같은 소셜 계정으로 다시 가입할 수 있도록 연결 삭제
        userIdentityRepository.deleteAllByUserId(userId);

        // 삭제 처리된 리뷰·게시글·리스트·댓글은 조회 제외 대상이라 카운터 차감 불필요
        String avatarKey = user.getAvatarKey();
        user.withdraw(passwordEncoder.encode(UUID.randomUUID().toString()));
        if (avatarKey != null) {
            eventPublisher.publishEvent(new MediaDeleteRequested(avatarKey));
        }
    }

    private <T> void undoLikes(List<Long> targetIds, Function<Long, Optional<T>> lockTarget,
            Predicate<Long> deleteLike, Consumer<T> decrease) {
        for (Long targetId : targetIds) {
            lockTarget.apply(targetId).ifPresent(target -> {
                if (deleteLike.test(targetId)) {
                    decrease.accept(target);
                }
            });
        }
    }
}
