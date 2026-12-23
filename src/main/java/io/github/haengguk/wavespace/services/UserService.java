package io.github.haengguk.wavespace.services;

import io.github.haengguk.wavespace.dto.BoardResponseDto;
import io.github.haengguk.wavespace.dto.MyRatingStatsResponseDto;
import io.github.haengguk.wavespace.dto.PostResponseDto;
import io.github.haengguk.wavespace.dto.PreferredGenresResponseDto;
import io.github.haengguk.wavespace.dto.PublicUserResponseDto;
import io.github.haengguk.wavespace.dto.ReviewResponseDto;
import io.github.haengguk.wavespace.dto.SignupRequestDto;
import io.github.haengguk.wavespace.dto.UserResponseDto;
import io.github.haengguk.wavespace.dto.UserUpdateRequestDto;
import io.github.haengguk.wavespace.dto.SongResponseDto;
import io.github.haengguk.wavespace.exceptions.BusinessException;
import io.github.haengguk.wavespace.exceptions.ErrorCode;
import io.github.haengguk.wavespace.models.PreferredGenre;
import io.github.haengguk.wavespace.models.User;
import io.github.haengguk.wavespace.security.EmailVerificationPolicy;
import io.github.haengguk.wavespace.repositories.ListenLaterRepository;
import io.github.haengguk.wavespace.repositories.ListenRepository;
import io.github.haengguk.wavespace.repositories.FollowRepository;
import io.github.haengguk.wavespace.repositories.MusicListRepository;
import io.github.haengguk.wavespace.repositories.SongLikeRepository;
import io.github.haengguk.wavespace.repositories.PostRepository;
import io.github.haengguk.wavespace.models.Review;
import io.github.haengguk.wavespace.models.ReviewSubjectType;
import io.github.haengguk.wavespace.repositories.ReviewLikeRepository;
import io.github.haengguk.wavespace.repositories.ReviewRepository;
import io.github.haengguk.wavespace.repositories.UserIdentityRepository;
import io.github.haengguk.wavespace.repositories.UserRepository;
import io.github.haengguk.wavespace.validation.EmailAddresses;
import io.github.haengguk.wavespace.validation.PasswordFormatValidator;
import io.github.haengguk.wavespace.validation.SortWhitelist;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Pageable;
import org.springframework.data.domain.Sort;

import java.time.Clock;
import java.time.LocalDateTime;
import java.util.Arrays;
import java.util.EnumSet;
import java.util.List;
import java.util.Set;
import java.util.stream.Collectors;

@Service
public class UserService {

    static final String DUPLICATE_LOGIN_ID_MESSAGE = "이미 사용 중인 아이디입니다.";
    static final String DUPLICATE_USERNAME_MESSAGE = "이미 사용 중인 사용자 이름입니다.";
    static final long NO_USER_ID = -1L;
    static final String USERNAME_CHANGE_INTERVAL_MESSAGE = "사용자 이름은 14일에 한 번만 바꿀 수 있습니다.";
    private static final int MAX_BIO_LENGTH = 255;
    private static final Sort LATEST = Sort.by(Sort.Direction.DESC, "createdAt");
    // 평가 기록 화면이 쓰는 정렬
    private static final SortWhitelist HISTORY_SORTS = SortWhitelist.of(LATEST, "createdAt", "ratingHalf");

    private final UserRepository userRepository;
    private final UserIdentityRepository userIdentityRepository;
    private final PasswordEncoder passwordEncoder;
    private final RefreshTokenService refreshTokenService;
    private final ReviewRepository reviewRepository;
    private final ReviewLikeRepository reviewLikeRepository;
    private final PostRepository postRepository;
    private final ListenRepository listenRepository;
    private final ListenLaterRepository listenLaterRepository;
    private final SongLikeRepository songLikeRepository;
    private final FollowRepository followRepository;
    private final MusicListRepository musicListRepository;
    private final UsernameService usernameService;
    private final Clock clock;
    private final ArtistMediaResolver artistMedia;
    private final EmailVerificationPolicy emailVerificationPolicy;
    private final SensitiveActionGuard sensitiveActionGuard;

    public UserService(
            UserRepository userRepository,
            UserIdentityRepository userIdentityRepository,
            PasswordEncoder passwordEncoder,
            RefreshTokenService refreshTokenService,
            ReviewRepository reviewRepository,
            ReviewLikeRepository reviewLikeRepository,
            PostRepository postRepository,
            ListenRepository listenRepository,
            ListenLaterRepository listenLaterRepository,
            SongLikeRepository songLikeRepository,
            FollowRepository followRepository,
            MusicListRepository musicListRepository,
            UsernameService usernameService,
            Clock clock,
            ArtistMediaResolver artistMedia,
            EmailVerificationPolicy emailVerificationPolicy,
            SensitiveActionGuard sensitiveActionGuard) {
        this.userRepository = userRepository;
        this.userIdentityRepository = userIdentityRepository;
        this.passwordEncoder = passwordEncoder;
        this.refreshTokenService = refreshTokenService;
        this.reviewRepository = reviewRepository;
        this.reviewLikeRepository = reviewLikeRepository;
        this.postRepository = postRepository;
        this.listenRepository = listenRepository;
        this.listenLaterRepository = listenLaterRepository;
        this.songLikeRepository = songLikeRepository;
        this.followRepository = followRepository;
        this.musicListRepository = musicListRepository;
        this.usernameService = usernameService;
        this.clock = clock;
        this.artistMedia = artistMedia;
        this.emailVerificationPolicy = emailVerificationPolicy;
        this.sensitiveActionGuard = sensitiveActionGuard;
    }

    // 이메일은 미인증 상태로 저장. 같은 주소를 다른 계정이 인증했더라도 가입은 막지 않고 인증 단계에서 409
    public Long signup(SignupRequestDto signupRequestDto) {
        String username = signupRequestDto.getUsername();
        String requestedLoginId = signupRequestDto.getLoginId();
        // 로그인 아이디를 보내지 않는 이전 가입 화면은 사용자 이름을 로그인 아이디로도 사용
        String loginId = requestedLoginId == null || requestedLoginId.isBlank() ? username : requestedLoginId;

        assertSignupNamesAvailable(loginId, username);

        User user = new User(loginId, username, passwordEncoder.encode(signupRequestDto.getPassword()));
        user.changeUnverifiedEmail(EmailAddresses.normalize(signupRequestDto.getEmail()));
        user.setTermsAgreedAt(LocalDateTime.now(clock));
        try {
            userRepository.saveAndFlush(user);
        } catch (DataIntegrityViolationException e) {
            // 동시에 같은 값으로 가입한 경우. 어느 값이 겹쳤는지 다시 확인해 알맞은 문구로 응답
            assertSignupNamesAvailable(loginId, username);
            throw new BusinessException(ErrorCode.CONFLICT, DUPLICATE_LOGIN_ID_MESSAGE);
        }
        return user.getId();
    }

    private void assertSignupNamesAvailable(String loginId, String username) {
        if (userRepository.existsByLoginIdLower(loginId)) {
            throw new BusinessException(ErrorCode.CONFLICT, DUPLICATE_LOGIN_ID_MESSAGE);
        }
        usernameService.assertAvailable(username, NO_USER_ID);
    }

    // 같은 회원의 동시 변경이 변경 간격을 함께 통과하지 않도록 회원 행 잠금
    @Transactional
    public UserResponseDto changeUsername(Long userId, String username) {
        User user = userRepository.findByIdForUpdate(userId)
                .orElseThrow(() -> new BusinessException(ErrorCode.NOT_FOUND, "사용자를 찾을 수 없습니다."));
        if (username.equals(user.getUsername())) {
            throw new BusinessException(ErrorCode.BAD_REQUEST, "지금 쓰고 있는 사용자 이름입니다.");
        }
        LocalDateTime now = LocalDateTime.now(clock);
        if (!user.canChangeUsernameAt(now)) {
            throw new BusinessException(ErrorCode.BAD_REQUEST, USERNAME_CHANGE_INTERVAL_MESSAGE);
        }
        // 본인 이름의 대소문자만 바꾸는 변경은 허용
        usernameService.assertAvailable(username, userId);
        user.changeUsername(username, now);
        try {
            userRepository.saveAndFlush(user);
        } catch (DataIntegrityViolationException e) {
            throw new BusinessException(ErrorCode.CONFLICT, DUPLICATE_USERNAME_MESSAGE);
        }
        return toMyInfo(user);
    }

    @Transactional(readOnly = true)
    public MyRatingStatsResponseDto getMyRatingStats(Long userId) {
        return ratingStatsOf(userId);
    }

    @Transactional(readOnly = true)
    public MyRatingStatsResponseDto getPublicRatingStats(Long userId) {
        findActiveUser(userId);
        return ratingStatsOf(userId);
    }

    private MyRatingStatsResponseDto ratingStatsOf(Long userId) {
        RatingDistribution distribution = RatingDistribution.from(reviewRepository.countRatingsByUserId(userId));
        return new MyRatingStatsResponseDto(distribution.total(), distribution.average(), distribution.buckets());
    }

    @Transactional(readOnly = true)
    public UserResponseDto getMyInfo(Long userId) {
        return toMyInfo(findUser(userId));
    }

    @Transactional
    public UserResponseDto updateUserInfo(Long userId, UserUpdateRequestDto requestDto) {
        User persistentUser = findUser(userId);

        if (requestDto.getPassword() != null && !requestDto.getPassword().isEmpty()) {
            // 토큰만 탈취된 경우 계정까지 넘어가지 않도록 본인 재확인. 비밀번호 없는 소셜 계정은 최근 재인증 뒤 "설정"으로 동작
            sensitiveActionGuard.confirm(persistentUser, requestDto.getCurrentPassword());
            if (persistentUser.isAdmin() && !PasswordFormatValidator.isLongEnoughForAdmin(requestDto.getPassword())) {
                throw new BusinessException(ErrorCode.BAD_REQUEST, "관리자 비밀번호는 "
                        + PasswordFormatValidator.ADMIN_MIN_LENGTH + "자 이상이어야 합니다.");
            }
            if (!persistentUser.hasPassword()) {
                assignLoginIdForPasswordLogin(persistentUser, requestDto.getLoginId());
            }
            persistentUser.setPassword(passwordEncoder.encode(requestDto.getPassword()));
            // 비밀번호를 바꾸면 다른 기기의 세션도 이어지지 않도록 리프레시 토큰 전체 폐기
            refreshTokenService.revokeAll(userId);
        }

        if (requestDto.getBio() != null) {
            if (requestDto.getBio().length() > MAX_BIO_LENGTH) {
                throw new BusinessException(ErrorCode.BAD_REQUEST, "소개는 255자 이하로 입력해주세요.");
            }
            persistentUser.setBio(requestDto.getBio());
        }

        try {
            userRepository.saveAndFlush(persistentUser);
        } catch (DataIntegrityViolationException e) {
            // 같은 로그인 아이디를 동시에 정한 경우
            throw new BusinessException(ErrorCode.CONFLICT, DUPLICATE_LOGIN_ID_MESSAGE);
        }

        return toMyInfo(persistentUser);
    }

    // 비밀번호를 처음 설정하는 소셜 전용 계정은 로그인 아이디도 함께 정함. 이미 있으면 보낸 값은 무시
    private void assignLoginIdForPasswordLogin(User user, String requestedLoginId) {
        if (user.getLoginId() != null) {
            return;
        }
        if (requestedLoginId == null || requestedLoginId.isBlank()) {
            throw new BusinessException(ErrorCode.BAD_REQUEST, "비밀번호로 로그인할 때 쓸 아이디를 입력해주세요.");
        }
        if (userRepository.existsByLoginIdLower(requestedLoginId)) {
            throw new BusinessException(ErrorCode.CONFLICT, DUPLICATE_LOGIN_ID_MESSAGE);
        }
        user.assignLoginId(requestedLoginId);
    }

    private UserResponseDto toMyInfo(User user) {
        return UserResponseDto.from(user, listenRepository.countByUserId(user.getId()),
                listenLaterRepository.countByUserId(user.getId()),
                countVisibleLists(user.getId(), user.getId()),
                userIdentityRepository.findLinkedProviderNames(user.getId()),
                emailVerificationPolicy.isPending(user));
    }

    @Transactional
    public PreferredGenresResponseDto updatePreferredGenres(Long userId, List<String> genreCodes) {
        Set<PreferredGenre> genres = EnumSet.noneOf(PreferredGenre.class);
        for (String code : genreCodes) {
            genres.add(parseGenre(code));
        }
        User user = findUser(userId);
        user.replacePreferredGenres(genres);
        return new PreferredGenresResponseDto(Arrays.stream(PreferredGenre.values())
                .filter(genres::contains)
                .map(Enum::name)
                .toList());
    }

    @Transactional
    public void completeOnboarding(Long userId) {
        findUser(userId).completeOnboarding();
    }

    private PreferredGenre parseGenre(String code) {
        return PreferredGenre.findByCode(code)
                .filter(PreferredGenre::isSelectable)
                .orElseThrow(() -> new BusinessException(ErrorCode.BAD_REQUEST, "알 수 없는 장르입니다."));
    }

    private User findUser(Long userId) {
        return userRepository.findById(userId)
                .orElseThrow(() -> new BusinessException(ErrorCode.NOT_FOUND, "사용자를 찾을 수 없습니다."));
    }

    @Transactional(readOnly = true)
    public PublicUserResponseDto getPublicProfile(Long userId, Long viewerId) {
        User user = findActiveUser(userId);
        boolean followedByMe = viewerId != null && !viewerId.equals(userId)
                && followRepository.existsByFollowerIdAndFolloweeId(viewerId, userId);
        return PublicUserResponseDto.of(user,
                reviewRepository.countByUserIdAndDeletedAtIsNull(userId),
                reviewRepository.countWrittenByUserId(userId),
                postRepository.countByUserIdAndDeletedAtIsNull(userId),
                followRepository.countFollowers(userId),
                followRepository.countFollowing(userId),
                listenRepository.countByUserId(userId),
                listenLaterRepository.countByUserId(userId),
                countVisibleLists(userId, viewerId),
                followedByMe);
    }

    // 프로필의 리스트 탭과 같은 기준. 본인은 빈 리스트와 비공개 리스트도 봄
    private long countVisibleLists(Long userId, Long viewerId) {
        return userId.equals(viewerId)
                ? musicListRepository.countByUserIdAndDeletedAtIsNull(userId)
                : musicListRepository.countPublicByOwner(userId);
    }

    // 기본은 별점만 남긴 평가까지 전부(평가 기록 화면). hasText면 글 있는 리뷰만
    @Transactional(readOnly = true)
    public Page<ReviewResponseDto> getPublicReviews(Long userId, ReviewSubjectType type, boolean hasText,
            Pageable pageable, Long viewerId) {
        findActiveUser(userId);
        Pageable sorted = historyPageable(pageable);
        Page<Review> page = hasText ? findWrittenHistory(userId, type, sorted) : findHistory(userId, type, sorted);
        Set<Long> likedIds = viewerId == null || page.isEmpty() ? Set.of()
                : Set.copyOf(reviewLikeRepository.findLikedReviewIds(viewerId, page.getContent().stream().map(Review::getId).toList()));
        return page.map(review -> ReviewResponseDto.from(review, likedIds.contains(review.getId()),
                        artistMedia.image(review.getArtist())));
    }

    private Page<Review> findHistory(Long userId, ReviewSubjectType type, Pageable pageable) {
        if (type == null) {
            return reviewRepository.findByUserIdAndDeletedAtIsNull(userId, pageable);
        }
        return switch (type) {
            case SONG -> reviewRepository.findByUserIdAndDeletedAtIsNullAndAlbumIsNullAndArtistIsNull(userId, pageable);
            case ALBUM -> reviewRepository.findByUserIdAndDeletedAtIsNullAndAlbumIsNotNull(userId, pageable);
            case ARTIST -> reviewRepository.findByUserIdAndDeletedAtIsNullAndArtistIsNotNull(userId, pageable);
        };
    }

    private Page<Review> findWrittenHistory(Long userId, ReviewSubjectType type, Pageable pageable) {
        if (type == null) {
            return reviewRepository.findWrittenByUserId(userId, pageable);
        }
        return switch (type) {
            case SONG -> reviewRepository.findWrittenSongReviewsByUserId(userId, pageable);
            case ALBUM -> reviewRepository.findWrittenAlbumReviewsByUserId(userId, pageable);
            case ARTIST -> reviewRepository.findWrittenArtistReviewsByUserId(userId, pageable);
        };
    }

    @Transactional(readOnly = true)
    public Page<BoardResponseDto> getPublicPosts(Long userId, Pageable pageable) {
        findActiveUser(userId);
        return postRepository.findByUserIdAndDeletedAtIsNull(userId, pageable).map(BoardResponseDto::from);
    }

    // 같은 별점끼리는 최근 평가가 먼저 오도록 작성일 역순을 덧붙임
    private static Pageable historyPageable(Pageable pageable) {
        Pageable allowed = HISTORY_SORTS.apply(pageable);
        Sort sort = allowed.getSort();
        if (sort.getOrderFor("createdAt") != null) {
            return allowed;
        }
        return PageRequest.of(allowed.getPageNumber(), allowed.getPageSize(), sort.and(LATEST));
    }

    // 탈퇴했거나 없는 사용자는 구분하지 않고 같은 404로 응답한다.
    private User findActiveUser(Long userId) {
        return userRepository.findById(userId)
                .filter(user -> !user.isWithdrawn())
                .orElseThrow(() -> new BusinessException(ErrorCode.NOT_FOUND, "사용자를 찾을 수 없습니다."));
    }

    // 기본은 별점만 남긴 평가까지 전부. hasText면 글 있는 리뷰만
    @Transactional(readOnly = true)
    public List<ReviewResponseDto> getMyReviews(Long userId, boolean hasText) {
        List<Review> reviews = hasText
                ? reviewRepository.findWrittenByUserIdOrderByCreatedAtDesc(userId)
                : reviewRepository.findByUserIdAndDeletedAtIsNullOrderByCreatedAtDesc(userId);
        Set<Long> likedIds = reviews.isEmpty() ? Set.of()
                : Set.copyOf(reviewLikeRepository.findLikedReviewIds(userId, reviews.stream().map(Review::getId).toList()));
        return reviews.stream()
                .map(review -> ReviewResponseDto.from(review, likedIds.contains(review.getId()),
                        artistMedia.image(review.getArtist())))
                .collect(Collectors.toList());
    }

    @Transactional(readOnly = true)
    public List<SongResponseDto> getMyLikedSongs(Long userId) {
        return songLikeRepository.findByUserIdOrderByIdDesc(userId).stream()
                .map(songLike -> SongResponseDto.from(songLike.getSong()))
                .collect(Collectors.toList());
    }

    @Transactional(readOnly = true)
    public List<BoardResponseDto> getMyPosts(Long userId) {
        return postRepository.findByUserIdAndDeletedAtIsNullOrderByCreatedAtDesc(userId).stream()
                .map(BoardResponseDto::from)
                .collect(Collectors.toList());
    }
}
