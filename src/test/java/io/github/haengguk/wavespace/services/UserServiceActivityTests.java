package io.github.haengguk.wavespace.services;

import io.github.haengguk.wavespace.dto.BoardResponseDto;
import io.github.haengguk.wavespace.dto.ReviewResponseDto;
import io.github.haengguk.wavespace.dto.SignupRequestDto;
import io.github.haengguk.wavespace.dto.UserResponseDto;
import io.github.haengguk.wavespace.dto.SongResponseDto;
import io.github.haengguk.wavespace.dto.UserUpdateRequestDto;
import io.github.haengguk.wavespace.exceptions.BusinessException;
import io.github.haengguk.wavespace.exceptions.ErrorCode;
import io.github.haengguk.wavespace.models.Post;
import io.github.haengguk.wavespace.models.Review;
import io.github.haengguk.wavespace.models.Song;
import io.github.haengguk.wavespace.models.SongLike;
import io.github.haengguk.wavespace.models.User;
import io.github.haengguk.wavespace.security.EmailVerificationPolicy;
import io.github.haengguk.wavespace.security.RateLimiter;
import io.github.haengguk.wavespace.repositories.ListenLaterRepository;
import io.github.haengguk.wavespace.repositories.ListenRepository;
import io.github.haengguk.wavespace.repositories.MusicListRepository;
import io.github.haengguk.wavespace.repositories.PostRepository;
import io.github.haengguk.wavespace.repositories.ReviewLikeRepository;
import io.github.haengguk.wavespace.repositories.ReviewRepository;
import io.github.haengguk.wavespace.repositories.SongLikeRepository;
import io.github.haengguk.wavespace.repositories.UserIdentityRepository;
import io.github.haengguk.wavespace.repositories.UserRepository;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.InjectMocks;
import org.mockito.Mock;
import org.mockito.Spy;
import org.springframework.test.util.ReflectionTestUtils;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.security.crypto.password.PasswordEncoder;

import java.math.BigDecimal;
import java.util.List;
import java.util.Optional;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyLong;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.Mockito.doThrow;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

@ExtendWith(MockitoExtension.class)
class UserServiceActivityTests {

    @Mock
    private UserRepository userRepository;
    @Mock
    private UserIdentityRepository userIdentityRepository;
    @Mock
    private PasswordEncoder passwordEncoder;
    @Mock
    private RefreshTokenService refreshTokenService;
    @Mock
    private ReviewRepository reviewRepository;
    @Mock
    private ReviewLikeRepository reviewLikeRepository;
    @Mock
    private PostRepository postRepository;
    @Mock
    private ListenLaterRepository listenLaterRepository;
    @Mock
    private ListenRepository listenRepository;
    @Mock
    private SongLikeRepository songLikeRepository;
    @Mock
    private MusicListRepository musicListRepository;
    @Mock
    private UsernameService usernameService;
    @Mock
    private ArtistMediaResolver artistMedia;
    @Spy
    private EmailVerificationPolicy emailVerificationPolicy = new EmailVerificationPolicy(true);

    @InjectMocks
    private UserService userService;

    private final RecentAuthStore recentAuthStore = new RecentAuthStore();
    private User user;
    private Song song;

    @BeforeEach
    void setUp() {
        // 비밀번호 확인은 목으로 바꾸지 않고 같은 인코더 목을 쓰는 실제 확인 로직으로 검사
        ReflectionTestUtils.setField(userService, "sensitiveActionGuard",
                new SensitiveActionGuard(passwordEncoder, new RateLimiter(), recentAuthStore));
        user = new User();
        user.setId(1L);
        user.setUsername("musicfan");

        song = new Song();
        song.setId(10L);
        song.setItunesTrackId(1234L);
        song.setTitle("Test Song");
        song.setArtist("Test Artist");
        song.applyReviewStats(8, 4.5);
    }

    @Test
    void 좋아요한_곡을_최신순으로_응답한다() {
        SongLike songLike = new SongLike(user, song);
        when(songLikeRepository.findByUserIdOrderByIdDesc(user.getId())).thenReturn(List.of(songLike));

        List<SongResponseDto> result = userService.getMyLikedSongs(user.getId());

        assertThat(result).hasSize(1);
        assertThat(result.get(0).getArtist()).isEqualTo("Test Artist");
        assertThat(result.get(0).getAverageRating()).isEqualTo(4.5);
        assertThat(result.get(0).getReviewCount()).isEqualTo(8);
    }

    @Test
    void 소개글만_수정하면_비밀번호는_변경하지_않는다() {
        UserUpdateRequestDto request = new UserUpdateRequestDto();
        request.setBio("새로운 소개");
        when(userRepository.findById(1L)).thenReturn(Optional.of(user));

        UserResponseDto result = userService.updateUserInfo(user.getId(), request);

        assertThat(result.getBio()).isEqualTo("새로운 소개");
        verify(passwordEncoder, never()).encode(anyString());
        verify(userRepository).saveAndFlush(user);
        verify(refreshTokenService, never()).revokeAll(anyLong());
    }

    @Test
    void 현재_비밀번호가_맞으면_새_비밀번호를_암호화해서_저장한다() {
        user.setPassword("encoded-old");
        UserUpdateRequestDto request = new UserUpdateRequestDto();
        request.setCurrentPassword("old-password");
        request.setPassword("new-password");
        when(userRepository.findById(1L)).thenReturn(Optional.of(user));
        when(passwordEncoder.matches("old-password", "encoded-old")).thenReturn(true);
        when(passwordEncoder.encode("new-password")).thenReturn("encoded-password");

        userService.updateUserInfo(user.getId(), request);

        assertThat(user.getPassword()).isEqualTo("encoded-password");
        verify(userRepository).saveAndFlush(user);
        verify(refreshTokenService).revokeAll(1L);
    }

    @Test
    void 비밀번호가_없는_소셜_계정은_재인증_뒤_현재_비밀번호_없이_비밀번호와_로그인_아이디를_설정한다() {
        recentAuthStore.mark(1L);
        UserUpdateRequestDto request = new UserUpdateRequestDto();
        request.setPassword("new-password");
        request.setLoginId("social_fan");
        when(userRepository.findById(1L)).thenReturn(Optional.of(user));
        when(passwordEncoder.encode("new-password")).thenReturn("encoded-password");

        userService.updateUserInfo(user.getId(), request);

        assertThat(user.hasPassword()).isTrue();
        assertThat(user.getPassword()).isEqualTo("encoded-password");
        assertThat(user.getLoginId()).isEqualTo("social_fan");
        verify(passwordEncoder, never()).matches(anyString(), anyString());
        verify(refreshTokenService).revokeAll(1L);
    }

    @Test
    void 비밀번호가_없는_소셜_계정도_재인증_없이는_비밀번호를_설정할_수_없다() {
        UserUpdateRequestDto request = new UserUpdateRequestDto();
        request.setPassword("new-password");
        request.setLoginId("social_fan");
        when(userRepository.findById(1L)).thenReturn(Optional.of(user));

        assertThatThrownBy(() -> userService.updateUserInfo(user.getId(), request))
                .isInstanceOf(BusinessException.class)
                .hasFieldOrPropertyWithValue("errorCode", ErrorCode.REAUTH_REQUIRED);

        assertThat(user.hasPassword()).isFalse();
        assertThat(user.getLoginId()).isNull();
        verify(passwordEncoder, never()).encode(anyString());
    }

    @Test
    void 현재_비밀번호_없이는_비밀번호를_바꿀_수_없다() {
        user.setPassword("encoded-old");
        UserUpdateRequestDto request = new UserUpdateRequestDto();
        request.setPassword("new-password");
        when(userRepository.findById(1L)).thenReturn(Optional.of(user));

        assertThatThrownBy(() -> userService.updateUserInfo(user.getId(), request))
                .isInstanceOf(BusinessException.class)
                .hasFieldOrPropertyWithValue("errorCode", ErrorCode.BAD_REQUEST)
                .hasMessageContaining("현재 비밀번호를 입력");

        verify(passwordEncoder, never()).encode(anyString());
        verify(userRepository, never()).save(any(User.class));
    }

    @Test
    void 현재_비밀번호가_틀리면_비밀번호를_바꿀_수_없다() {
        user.setPassword("encoded-old");
        UserUpdateRequestDto request = new UserUpdateRequestDto();
        request.setCurrentPassword("wrong-password");
        request.setPassword("new-password");
        when(userRepository.findById(1L)).thenReturn(Optional.of(user));
        when(passwordEncoder.matches("wrong-password", "encoded-old")).thenReturn(false);

        assertThatThrownBy(() -> userService.updateUserInfo(user.getId(), request))
                .isInstanceOf(BusinessException.class)
                .hasFieldOrPropertyWithValue("errorCode", ErrorCode.BAD_REQUEST)
                .hasMessageContaining("현재 비밀번호가 일치하지 않습니다");

        assertThat(user.getPassword()).isEqualTo("encoded-old");
        verify(userRepository, never()).save(any(User.class));
        verify(refreshTokenService, never()).revokeAll(anyLong());
    }

    @Test
    void 내_리뷰는_곡_정보를_포함한_DTO로_응답한다() {
        Review review = new Review();
        review.setId(20L);
        review.setUser(user);
        review.setSong(song);
        review.setRating(BigDecimal.valueOf(4));
        review.setComment("좋은 곡");
        when(reviewRepository.findByUserIdAndDeletedAtIsNullOrderByCreatedAtDesc(user.getId())).thenReturn(List.of(review));

        List<ReviewResponseDto> result = userService.getMyReviews(user.getId(), false);

        assertThat(result).hasSize(1);
        assertThat(result.get(0).getSongTitle()).isEqualTo("Test Song");
        assertThat(result.get(0).getUsername()).isEqualTo("musicfan");
    }

    @Test
    void 내_게시글에는_실제_댓글수를_채워서_응답한다() {
        Post post = new Post();
        post.setId(30L);
        post.setUser(user);
        post.setTitle("테스트 게시글");
        when(postRepository.findByUserIdAndDeletedAtIsNullOrderByCreatedAtDesc(user.getId())).thenReturn(List.of(post));
        post.increaseCommentCount();
        post.increaseCommentCount();

        List<BoardResponseDto> result = userService.getMyPosts(user.getId());

        assertThat(result).hasSize(1);
        assertThat(result.get(0).getCommentCount()).isEqualTo(2);
    }

    @Test
    void 중복된_아이디로는_가입할_수_없다() {
        SignupRequestDto request = new SignupRequestDto();
        request.setUsername("musicfan");
        request.setPassword("1234");
        when(userRepository.existsByLoginIdLower("musicfan")).thenReturn(true);

        assertThatThrownBy(() -> userService.signup(request))
                .isInstanceOf(BusinessException.class)
                .hasFieldOrPropertyWithValue("errorCode", ErrorCode.CONFLICT)
                .hasMessageContaining("이미 사용 중인 아이디");

        verify(userRepository, never()).saveAndFlush(any(User.class));
    }

    @Test
    void 로그인_아이디가_달라도_사용자_이름이_겹치면_가입할_수_없다() {
        SignupRequestDto request = new SignupRequestDto();
        request.setLoginId("fresh_login");
        request.setUsername("MusicFan");
        request.setPassword("1234");
        doThrow(new BusinessException(ErrorCode.CONFLICT, UserService.DUPLICATE_USERNAME_MESSAGE))
                .when(usernameService).assertAvailable("MusicFan", UserService.NO_USER_ID);

        assertThatThrownBy(() -> userService.signup(request))
                .isInstanceOf(BusinessException.class)
                .hasFieldOrPropertyWithValue("errorCode", ErrorCode.CONFLICT)
                .hasMessageContaining("이미 사용 중인 사용자 이름");

        verify(userRepository).existsByLoginIdLower("fresh_login");
        verify(userRepository, never()).saveAndFlush(any(User.class));
    }

    @Test
    void 존재하지_않는_사용자_정보는_수정할_수_없다() {
        UserUpdateRequestDto request = new UserUpdateRequestDto();
        when(userRepository.findById(1L)).thenReturn(Optional.empty());

        assertThatThrownBy(() -> userService.updateUserInfo(user.getId(), request))
                .isInstanceOf(BusinessException.class)
                .hasFieldOrPropertyWithValue("errorCode", ErrorCode.NOT_FOUND)
                .hasMessageContaining("사용자를 찾을 수 없습니다");

        verify(userRepository, never()).save(any(User.class));
    }
}
