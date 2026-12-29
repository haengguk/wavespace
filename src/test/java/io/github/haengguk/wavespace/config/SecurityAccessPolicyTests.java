package io.github.haengguk.wavespace.config;

import io.github.haengguk.wavespace.controllers.AdminAuditController;
import io.github.haengguk.wavespace.controllers.AdminController;
import io.github.haengguk.wavespace.controllers.AdminStatsController;
import io.github.haengguk.wavespace.controllers.AdminPostController;
import io.github.haengguk.wavespace.controllers.AdminUserController;
import io.github.haengguk.wavespace.dto.AdminUserFilter;
import io.github.haengguk.wavespace.dto.AdminUserSort;
import io.github.haengguk.wavespace.models.AdminAuditAction;
import io.github.haengguk.wavespace.services.AdminAuditService;
import io.github.haengguk.wavespace.services.AdminUserService;
import io.github.haengguk.wavespace.controllers.AlbumController;
import io.github.haengguk.wavespace.controllers.ConcertController;
import io.github.haengguk.wavespace.controllers.DigController;
import io.github.haengguk.wavespace.controllers.ApiAuthController;
import io.github.haengguk.wavespace.controllers.ArtistController;
import io.github.haengguk.wavespace.controllers.FeedController;
import io.github.haengguk.wavespace.controllers.FollowController;
import io.github.haengguk.wavespace.controllers.FollowSuggestionController;
import io.github.haengguk.wavespace.dto.AdminReportQueue;
import io.github.haengguk.wavespace.dto.AdminSummaryResponseDto;
import io.github.haengguk.wavespace.dto.AuthResponseDto;
import io.github.haengguk.wavespace.dto.AuthUserDto;
import io.github.haengguk.wavespace.dto.FeedPageResponseDto;
import io.github.haengguk.wavespace.dto.NotificationPageResponseDto;
import io.github.haengguk.wavespace.dto.PostCommentLikeResponseDto;
import io.github.haengguk.wavespace.dto.ReviewPageResponseDto;
import io.github.haengguk.wavespace.dto.UnreadCountResponseDto;
import io.github.haengguk.wavespace.controllers.ListenController;
import io.github.haengguk.wavespace.controllers.ListenLaterController;
import io.github.haengguk.wavespace.controllers.MusicController;
import io.github.haengguk.wavespace.controllers.PreviewController;
import io.github.haengguk.wavespace.controllers.MusicListCommentController;
import io.github.haengguk.wavespace.controllers.MemberController;
import io.github.haengguk.wavespace.controllers.MusicListController;
import io.github.haengguk.wavespace.controllers.NotificationController;
import io.github.haengguk.wavespace.controllers.OgController;
import io.github.haengguk.wavespace.controllers.PostCommentController;
import io.github.haengguk.wavespace.controllers.PostController;
import io.github.haengguk.wavespace.dto.ArtistImageDto;
import io.github.haengguk.wavespace.dto.ArtistPhotoResponseDto;
import io.github.haengguk.wavespace.dto.ArtistRatingSummaryResponseDto;
import io.github.haengguk.wavespace.dto.SimilarArtistsResponseDto;
import io.github.haengguk.wavespace.dto.ArtistSetlistsResponseDto;
import io.github.haengguk.wavespace.dto.ArtistSearchResponseDto;
import io.github.haengguk.wavespace.dto.ArtistSongsResponseDto;
import io.github.haengguk.wavespace.dto.ConcertPageResponseDto;
import io.github.haengguk.wavespace.dto.ConcertSetlistsResponseDto;
import io.github.haengguk.wavespace.services.concert.ArtistConcertService;
import io.github.haengguk.wavespace.services.concert.ConcertQueryService;
import io.github.haengguk.wavespace.dto.MemberPageResponseDto;
import io.github.haengguk.wavespace.dto.UsernameAvailabilityResponseDto;
import io.github.haengguk.wavespace.dto.OgPreviewResponseDto;
import io.github.haengguk.wavespace.dto.PreviewTrackResponseDto;
import io.github.haengguk.wavespace.dto.SetlistDetailResponseDto;
import io.github.haengguk.wavespace.services.setlist.SetlistService;
import io.github.haengguk.wavespace.services.OgPreviewService;
import io.github.haengguk.wavespace.controllers.PreferredGenreController;
import io.github.haengguk.wavespace.controllers.ProfilePickController;
import io.github.haengguk.wavespace.controllers.RankingController;
import io.github.haengguk.wavespace.controllers.RaterController;
import io.github.haengguk.wavespace.controllers.ReviewCommentController;
import io.github.haengguk.wavespace.controllers.ReviewController;
import io.github.haengguk.wavespace.controllers.SetlistController;
import io.github.haengguk.wavespace.controllers.SocialAuthController;
import io.github.haengguk.wavespace.controllers.UserAvatarController;
import io.github.haengguk.wavespace.controllers.UserController;
import io.github.haengguk.wavespace.controllers.UserEmailController;
import io.github.haengguk.wavespace.controllers.UserIdentityController;
import io.github.haengguk.wavespace.controllers.UserReauthController;
import io.github.haengguk.wavespace.controllers.UserSessionController;
import io.github.haengguk.wavespace.dto.SocialPendingResponseDto;
import io.github.haengguk.wavespace.oauth.SocialCookies;
import io.github.haengguk.wavespace.services.SocialAuthService;
import io.github.haengguk.wavespace.services.SocialSignupService;
import io.github.haengguk.wavespace.services.UserIdentityService;
import io.github.haengguk.wavespace.exceptions.BusinessException;
import io.github.haengguk.wavespace.exceptions.ErrorCode;
import io.github.haengguk.wavespace.exceptions.RateLimitExceededException;
import io.github.haengguk.wavespace.security.AuthCookies;
import io.github.haengguk.wavespace.security.AuthUser;
import io.github.haengguk.wavespace.security.ClientIpResolver;
import io.github.haengguk.wavespace.security.EmailVerificationPolicy;
import io.github.haengguk.wavespace.services.SongService;
import io.github.haengguk.wavespace.repositories.UserRepository;
import io.github.haengguk.wavespace.models.ReviewSubjectType;
import io.github.haengguk.wavespace.models.ReviewTargetType;
import io.github.haengguk.wavespace.models.UserRole;
import io.github.haengguk.wavespace.services.AdminReportService;
import io.github.haengguk.wavespace.services.AdminStatsService;
import io.github.haengguk.wavespace.services.AlbumService;
import io.github.haengguk.wavespace.services.NewReleaseService;
import io.github.haengguk.wavespace.services.AuthService;
import io.github.haengguk.wavespace.services.AvatarService;
import io.github.haengguk.wavespace.services.AuthService.AuthResult;
import io.github.haengguk.wavespace.services.EmailVerificationService;
import io.github.haengguk.wavespace.services.PasswordResetService;
import io.github.haengguk.wavespace.services.PostCommentService;
import io.github.haengguk.wavespace.services.PostService;
import io.github.haengguk.wavespace.services.RefreshTokenService;
import io.github.haengguk.wavespace.services.FeedService;
import io.github.haengguk.wavespace.services.FollowService;
import io.github.haengguk.wavespace.services.FollowSuggestionService;
import io.github.haengguk.wavespace.services.DigFeedbackService;
import io.github.haengguk.wavespace.services.DigSessionService;
import io.github.haengguk.wavespace.services.WeeklyDigService;
import io.github.haengguk.wavespace.services.ListenLaterService;
import io.github.haengguk.wavespace.services.ListenService;
import io.github.haengguk.wavespace.services.ListBannerService;
import io.github.haengguk.wavespace.services.MusicListCommentService;
import io.github.haengguk.wavespace.services.MusicListItemService;
import io.github.haengguk.wavespace.services.MemberService;
import io.github.haengguk.wavespace.services.MusicListService;
import io.github.haengguk.wavespace.services.MusicSearchService;
import io.github.haengguk.wavespace.services.PreviewService;
import io.github.haengguk.wavespace.services.NotificationInboxService;
import io.github.haengguk.wavespace.services.ProfilePickService;
import io.github.haengguk.wavespace.services.RankingService;
import io.github.haengguk.wavespace.services.RaterService;
import io.github.haengguk.wavespace.services.ReviewCommentService;
import io.github.haengguk.wavespace.services.ArtistSearchService;
import io.github.haengguk.wavespace.services.ArtistSimilarService;
import io.github.haengguk.wavespace.services.ArtistSongService;
import io.github.haengguk.wavespace.services.ReviewService;
import io.github.haengguk.wavespace.services.TasteMatchService;
import io.github.haengguk.wavespace.services.UserService;
import io.github.haengguk.wavespace.services.UsernameService;
import io.github.haengguk.wavespace.services.UserSuspensionService;
import io.github.haengguk.wavespace.services.WithdrawalService;
import io.github.haengguk.wavespace.services.YoutubeService;
import jakarta.servlet.http.Cookie;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.WebMvcTest;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpMethod;
import org.springframework.mock.web.MockMultipartFile;
import org.springframework.http.MediaType;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.context.annotation.Import;
import org.springframework.data.domain.Page;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.authority.SimpleGrantedAuthority;
import org.springframework.security.test.context.support.WithMockUser;
import org.springframework.test.web.servlet.MockMvc;

import java.math.BigDecimal;
import java.util.Collections;
import java.util.List;
import java.util.Optional;

import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyBoolean;
import static org.mockito.ArgumentMatchers.anyInt;
import static org.hamcrest.Matchers.containsString;
import static org.hamcrest.Matchers.hasItems;
import static org.hamcrest.Matchers.not;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.doThrow;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.verifyNoInteractions;
import static org.mockito.Mockito.verifyNoMoreInteractions;
import static org.mockito.Mockito.when;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.authentication;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.delete;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.multipart;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.content;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.header;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@WebMvcTest({
        AdminController.class,
        AdminStatsController.class,
        AdminUserController.class,
        AdminPostController.class,
        AdminAuditController.class,
        AlbumController.class,
        MusicController.class,
        PreviewController.class,
        ArtistController.class,
        ReviewController.class,
        RaterController.class,
        ReviewCommentController.class,
        PostCommentController.class,
        PostController.class,
        UserController.class,
        UserAvatarController.class,
        MemberController.class,
        FollowController.class,
        FeedController.class,
        FollowSuggestionController.class,
        PreferredGenreController.class,
        ProfilePickController.class,
        MusicListController.class,
        MusicListCommentController.class,
        RankingController.class,
        NotificationController.class,
        OgController.class,
        ListenController.class,
        ListenLaterController.class,
        ApiAuthController.class,
        UserSessionController.class,
        UserEmailController.class,
        SocialAuthController.class,
        UserIdentityController.class,
        UserReauthController.class,
        SetlistController.class,
        ConcertController.class,
        DigController.class
})
@Import({SecurityConfig.class, ClockConfig.class, AuthCookies.class, ClientIpResolver.class, SocialCookies.class,
        EmailVerificationPolicy.class})
class SecurityAccessPolicyTests {

    @Autowired
    private MockMvc mockMvc;

    @MockitoBean
    private JwtUtil jwtUtil;
    @MockitoBean
    private UserRepository userRepository;
    @MockitoBean
    private MusicSearchService musicSearchService;
    @MockitoBean
    private YoutubeService youtubeService;
    @MockitoBean
    private SongService songService;
    @MockitoBean
    private AlbumService albumService;
    @MockitoBean
    private RaterService raterService;
    @MockitoBean
    private NewReleaseService newReleaseService;
    @MockitoBean
    private ReviewService reviewService;
    @MockitoBean
    private ArtistSimilarService artistSimilarService;
    @MockitoBean
    private ArtistSongService artistSongService;
    @MockitoBean
    private ArtistSearchService artistSearchService;
    @MockitoBean
    private ReviewCommentService reviewCommentService;
    @MockitoBean
    private PostCommentService postCommentService;
    @MockitoBean
    private UserService userService;
    @MockitoBean
    private AuthService authService;
    @MockitoBean
    private EmailVerificationService emailVerificationService;
    @MockitoBean
    private PasswordResetService passwordResetService;
    @MockitoBean
    private WithdrawalService withdrawalService;
    @MockitoBean
    private TasteMatchService tasteMatchService;
    @MockitoBean
    private AvatarService avatarService;
    @MockitoBean
    private SocialAuthService socialAuthService;
    @MockitoBean
    private SocialSignupService socialSignupService;
    @MockitoBean
    private UserIdentityService userIdentityService;
    @MockitoBean
    private FollowService followService;
    @MockitoBean
    private FeedService feedService;
    @MockitoBean
    private FollowSuggestionService followSuggestionService;
    @MockitoBean
    private DigSessionService digSessionService;
    @MockitoBean
    private DigFeedbackService digFeedbackService;
    @MockitoBean
    private WeeklyDigService weeklyDigService;
    @MockitoBean
    private ProfilePickService profilePickService;
    @MockitoBean
    private MusicListService musicListService;
    @MockitoBean
    private ListBannerService listBannerService;
    @MockitoBean
    private MusicListItemService musicListItemService;
    @MockitoBean
    private MusicListCommentService musicListCommentService;
    @MockitoBean
    private RankingService rankingService;
    @MockitoBean
    private NotificationInboxService notificationInboxService;
    @MockitoBean
    private ListenService listenService;
    @MockitoBean
    private ListenLaterService listenLaterService;
    @MockitoBean
    private AdminReportService adminReportService;
    @MockitoBean
    private AdminStatsService adminStatsService;
    @MockitoBean
    private AdminUserService adminUserService;
    @MockitoBean
    private AdminAuditService adminAuditService;
    @MockitoBean
    private UserSuspensionService userSuspensionService;
    @MockitoBean
    private PostService postService;
    @MockitoBean
    private OgPreviewService ogPreviewService;
    @MockitoBean
    private MemberService memberService;

    @MockitoBean
    private UsernameService usernameService;
    @MockitoBean
    private SetlistService setlistService;
    @MockitoBean
    private PreviewService previewService;
    @MockitoBean
    private ConcertQueryService concertQueryService;
    @MockitoBean
    private ArtistConcertService artistConcertService;

    // 이 슬라이스에는 actuator가 없어 허용된 경로는 404. 응답 내용은 HealthEndpointPostgreSqlIntegrationTests에서 확인
    @Test
    void 배포된_커밋_정보는_조회만_공개한다() throws Exception {
        mockMvc.perform(get("/actuator/info")).andExpect(status().isNotFound());

        mockMvc.perform(post("/actuator/info")).andExpect(status().isUnauthorized());
        mockMvc.perform(get("/actuator")).andExpect(status().isUnauthorized());
        mockMvc.perform(get("/actuator/env")).andExpect(status().isUnauthorized());
    }

    @Test
    void 비로그인_사용자도_음악을_검색할_수_있다() throws Exception {
        when(musicSearchService.searchMusic(eq("oasis"), any()))
                .thenReturn(Collections.emptyList());

        mockMvc.perform(get("/api/music/search")
                        .param("term", "oasis"))
                .andExpect(status().isOk());
        mockMvc.perform(get("/api/music/artists").param("term", "oasis")).andExpect(status().isOk());
        mockMvc.perform(get("/api/music/ratings").param("trackIds", "1,2")).andExpect(status().isOk());
        mockMvc.perform(get("/api/music/ratings")).andExpect(status().isOk());
        verify(musicSearchService).getRatings(List.of(1L, 2L), List.of());
        verify(musicSearchService).getRatings(List.of(), List.of());
        mockMvc.perform(get("/api/music/ratings").param("trackIds", "abc")).andExpect(status().isBadRequest());
    }

    @Test
    void 비로그인_사용자도_리뷰_대상의_미리듣기를_조회하고_없으면_204를_받는다() throws Exception {
        when(previewService.songPreview(11L)).thenReturn(Optional.of(
                new PreviewTrackResponseDto(11L, "Creep", "Radiohead", "cover.jpg", "https://p/11.m4a")));
        when(previewService.albumPreview(50L)).thenReturn(Optional.empty());
        when(previewService.artistPreview("Radiohead", 1L)).thenReturn(Optional.empty());

        mockMvc.perform(get("/api/music/previews/songs/11"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.previewUrl").value("https://p/11.m4a"));
        mockMvc.perform(get("/api/music/previews/albums/50"))
                .andExpect(status().isNoContent());
        mockMvc.perform(get("/api/music/previews/artists").param("name", "Radiohead").param("id", "1"))
                .andExpect(status().isNoContent());
        mockMvc.perform(post("/api/music/previews/songs/11"))
                .andExpect(status().isUnauthorized());
    }

    @Test
    void 비로그인_사용자도_링크_미리보기를_조회할_수_있다() throws Exception {
        when(ogPreviewService.preview(eq("songs"), eq("1"), any()))
                .thenReturn(new OgPreviewResponseDto("제목", "설명", null, "/songs/1"));

        mockMvc.perform(get("/api/og/songs/1"))
                .andExpect(status().isOk())
                .andExpect(header().string(HttpHeaders.CACHE_CONTROL, "public, max-age=600"))
                .andExpect(jsonPath("$.title").value("제목"));
    }

    @Test
    void 링크_미리보기_경로는_조회_외_메서드에_로그인이_필요하다() throws Exception {
        mockMvc.perform(post("/api/og/songs/1"))
                .andExpect(status().isUnauthorized());
        mockMvc.perform(delete("/api/og/songs/1"))
                .andExpect(status().isUnauthorized());

        verifyNoInteractions(ogPreviewService);
    }

    @Test
    void 비로그인_사용자도_세트리스트를_조회할_수_있다() throws Exception {
        when(setlistService.getArtistSetlists(eq("silica gel"), eq(1L), eq(1), any()))
                .thenReturn(ArtistSetlistsResponseDto.unlinked(1));
        when(setlistService.getSetlist(eq("6b7372f2"), any()))
                .thenReturn(new SetlistDetailResponseDto("6b7372f2", null, null, null, null, null, null, null, null,
                        List.of(), "https://www.setlist.fm/setlist/x.html"));

        mockMvc.perform(get("/api/artists/{artistName}/setlists", "silica gel").param("artistId", "1"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.linked").value(false));
        mockMvc.perform(get("/api/setlists/6b7372f2"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.id").value("6b7372f2"));
    }

    @Test
    void 비로그인_사용자도_공연을_조회할_수_있다() throws Exception {
        when(concertQueryService.getConcerts(any(), any(), any(), any(), any(), anyBoolean(), anyInt(), anyInt()))
                .thenReturn(new ConcertPageResponseDto(List.of(), 0, 20, 0, 0));
        when(artistConcertService.getArtistConcerts(any(), any(), any())).thenReturn(List.of());
        when(setlistService.getConcertSetlists(eq("PF307938"), any()))
                .thenReturn(ConcertSetlistsResponseDto.disabled());

        mockMvc.perform(get("/api/concerts")).andExpect(status().isOk());
        mockMvc.perform(get("/api/concerts/PF307938")).andExpect(status().isOk());
        mockMvc.perform(get("/api/concerts/PF307938/setlists")).andExpect(status().isOk());
        mockMvc.perform(get("/api/artists/{artistName}/concerts", "silica gel")).andExpect(status().isOk());
    }

    @Test
    void 공연_경로는_조회_외_메서드에_로그인이_필요하다() throws Exception {
        mockMvc.perform(post("/api/concerts")).andExpect(status().isUnauthorized());
        mockMvc.perform(delete("/api/concerts/PF307938")).andExpect(status().isUnauthorized());

        verifyNoInteractions(concertQueryService);
    }

    @Test
    void 세트리스트_경로는_조회_외_메서드에_로그인이_필요하다() throws Exception {
        mockMvc.perform(post("/api/setlists/6b7372f2"))
                .andExpect(status().isUnauthorized());
        mockMvc.perform(delete("/api/setlists/6b7372f2"))
                .andExpect(status().isUnauthorized());

        verifyNoInteractions(setlistService);
    }

    @Test
    void 비로그인_사용자도_아티스트를_조회할_수_있다() throws Exception {
        when(musicSearchService.getArtistAlbums("oasis", null))
                .thenReturn(Collections.emptyList());

        mockMvc.perform(get("/api/artists/oasis/albums"))
                .andExpect(status().isOk());
    }

    @Test
    void 비로그인_사용자도_아티스트의_인기_곡_전체를_조회할_수_있다() throws Exception {
        when(artistSongService.getSongs(1L))
                .thenReturn(new ArtistSongsResponseDto(1L, "oasis", List.of(), false));

        mockMvc.perform(get("/api/artists/{itunesArtistId}/songs", 1L))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.artistName").value("oasis"));
    }

    @Test
    void 비로그인_사용자도_이름으로_아티스트를_찾을_수_있다() throws Exception {
        when(artistSearchService.findByExactName("아이유"))
                .thenReturn(List.of(new ArtistSearchResponseDto("IU", 409076743L)));

        mockMvc.perform(get("/api/artists/search").param("q", "아이유"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$[0].itunesArtistId").value(409076743L));
    }

    @Test
    void 비로그인_사용자도_아티스트_사진을_번호로_한꺼번에_조회할_수_있다() throws Exception {
        when(musicSearchService.getArtistPhotos(List.of(1L, 2L))).thenReturn(List.of(
                new ArtistPhotoResponseDto(1L, ArtistImageDto.fanart("https://assets.fanart.tv/fanart/a.jpg"))));

        mockMvc.perform(get("/api/artists/photos").param("ids", "1,2"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.length()").value(1))
                .andExpect(jsonPath("$[0].itunesArtistId").value(1))
                .andExpect(jsonPath("$[0].image.source").value("FANART"));
        mockMvc.perform(get("/api/artists/photos")).andExpect(status().isOk());
        mockMvc.perform(get("/api/artists/photos").param("ids", "abc")).andExpect(status().isBadRequest());
    }

    @Test
    void 비로그인_사용자도_비슷한_아티스트를_조회할_수_있다() throws Exception {
        when(artistSimilarService.getSimilarArtists(1L))
                .thenReturn(new SimilarArtistsResponseDto("FOUND", List.of()));

        mockMvc.perform(get("/api/artists/{artistName}/similar", "oasis").param("artistId", "1"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.status").value("FOUND"));
    }

    @Test
    void 비로그인_사용자도_아티스트_평가를_조회하고_작성은_로그인이_필요하다() throws Exception {
        when(reviewService.getArtistRatings(eq(1L), eq(null)))
                .thenReturn(new ArtistRatingSummaryResponseDto(1L, 0, 0, 0.0, List.of(), null));
        when(reviewService.getReviewsByArtist(eq(1L), any(), any(), anyInt(), anyInt(), eq(null)))
                .thenReturn(Page.empty());

        mockMvc.perform(get("/api/artists/{artistName}/ratings", "oasis").param("artistId", "1"))
                .andExpect(status().isOk());
        mockMvc.perform(get("/api/artists/{artistName}/reviews", "oasis").param("artistId", "1"))
                .andExpect(status().isOk());
        mockMvc.perform(post("/api/artists/{artistName}/reviews", "oasis").param("artistId", "1")
                        .contentType("application/json").content("{\"rating\":4}"))
                .andExpect(status().isUnauthorized());

        verify(reviewService, never()).addArtistReview(any(), any(), any(), any());
    }

    @Test
    void 비로그인_사용자도_리뷰를_조회할_수_있다() throws Exception {
        when(reviewService.getAllReviews(any(), any())).thenReturn(Page.empty());

        mockMvc.perform(get("/api/reviews"))
                .andExpect(status().isOk());
    }

    @Test
    void 비로그인_사용자도_곡_리뷰를_별점별_페이지_단위로_조회할_수_있다() throws Exception {
        when(reviewService.getReviewBySong(eq(1L), eq("likes"), eq(new BigDecimal("4.5")), eq(false), eq(2),
                eq(ReviewService.SONG_REVIEW_PAGE_SIZE), eq(null)))
                .thenReturn(new ReviewPageResponseDto(List.of(), 2, ReviewService.SONG_REVIEW_PAGE_SIZE, true));

        mockMvc.perform(get("/api/reviews").param("songId", "1").param("sort", "likes").param("rating", "4.5")
                        .param("page", "2"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.content").isEmpty())
                .andExpect(jsonPath("$.page").value(2))
                .andExpect(jsonPath("$.last").value(true));
    }

    @Test
    void 비로그인_사용자도_곡_앨범_아티스트를_평가한_사람을_조회할_수_있다() throws Exception {
        mockMvc.perform(get("/api/songs/1/raters/rating-only").param("rating", "5")).andExpect(status().isOk());
        mockMvc.perform(get("/api/albums/1/raters/rating-only").param("rating", "5")).andExpect(status().isOk());
        mockMvc.perform(get("/api/artists/{artistName}/raters/rating-only", "oasis").param("artistId", "1")
                        .param("rating", "5"))
                .andExpect(status().isOk());
        mockMvc.perform(get("/api/songs/1/raters/followed")).andExpect(status().isOk());
        mockMvc.perform(get("/api/albums/1/raters/followed")).andExpect(status().isOk());

        verify(raterService).getFollowed(ReviewSubjectType.SONG, 1L, null);
    }

    @Test
    void 비로그인_사용자도_리뷰를_정렬과_조건으로_둘러볼_수_있다() throws Exception {
        when(reviewService.browseReviews(any(), any(), any(), any(), any(), anyInt(), anyInt(), any()))
                .thenReturn(Page.empty());

        mockMvc.perform(get("/api/reviews?order=week&type=ALBUM&genre=ROCK&decade=1990"))
                .andExpect(status().isOk());
    }

    @Test
    void 비로그인_사용자도_앨범_정보_분포_리뷰_인기_목록을_조회할_수_있다() throws Exception {
        when(reviewService.getReviewByAlbum(any(), any(), any(), anyBoolean(), anyInt(), anyInt(), any()))
                .thenReturn(Page.empty());

        mockMvc.perform(get("/api/albums/1")).andExpect(status().isOk());
        mockMvc.perform(get("/api/albums/1/ratings")).andExpect(status().isOk());
        mockMvc.perform(get("/api/albums/1/reviews")).andExpect(status().isOk());
        mockMvc.perform(get("/api/albums/popular")).andExpect(status().isOk());
        mockMvc.perform(get("/api/albums/new-releases?sort=latest&type=all&genre=ROCK"))
                .andExpect(status().isOk());
        verify(newReleaseService).getNewReleases("latest", "all", "ROCK", 0, NewReleaseService.DEFAULT_PAGE_SIZE);
    }

    @Test
    void 앨범_내_평가_상태는_로그인이_필요하다() throws Exception {
        mockMvc.perform(get("/api/albums/1/status"))
                .andExpect(status().isUnauthorized())
                .andExpect(jsonPath("$.code").value("UNAUTHORIZED"));

        verifyNoInteractions(albumService);
    }

    @Test
    void 로그인한_사용자는_앨범_내_평가_상태를_조회할_수_있다() throws Exception {
        AuthUser principal = new AuthUser(1L, "listener");

        mockMvc.perform(get("/api/albums/1/status")
                        .with(authentication(new UsernamePasswordAuthenticationToken(principal, null, List.of()))))
                .andExpect(status().isOk());

        verify(albumService).getStatus(1L, 1L);
    }

    @Test
    void 앨범_리뷰_작성은_로그인이_필요하다() throws Exception {
        mockMvc.perform(post("/api/albums/1/reviews")
                        .contentType("application/json")
                        .content("{\"rating\":4.5,\"comment\":\"좋음\"}"))
                .andExpect(status().isUnauthorized());

        verifyNoInteractions(reviewService);
    }

    @Test
    void 개인_정보_API는_로그인이_필요하다() throws Exception {
        mockMvc.perform(get("/api/users/me"))
                .andExpect(status().isUnauthorized())
                .andExpect(jsonPath("$.code").value("UNAUTHORIZED"));
    }

    @Test
    void 프로필_사진_업로드와_삭제는_로그인이_필요하다() throws Exception {
        mockMvc.perform(multipart(HttpMethod.PUT, "/api/users/me/avatar")
                        .file(new MockMultipartFile("file", "a.jpg", "image/jpeg", new byte[]{1, 2, 3})))
                .andExpect(status().isUnauthorized())
                .andExpect(jsonPath("$.code").value("UNAUTHORIZED"));
        mockMvc.perform(delete("/api/users/me/avatar"))
                .andExpect(status().isUnauthorized());

        verifyNoInteractions(avatarService);
    }

    @Test
    void 공개_프로필_조회는_로그인이_필요_없다() throws Exception {
        when(userService.getPublicReviews(any(), any(), anyBoolean(), any(), any())).thenReturn(Page.empty());
        when(userService.getPublicPosts(any(), any())).thenReturn(Page.empty());

        mockMvc.perform(get("/api/users/1/reviews")).andExpect(status().isOk());
        mockMvc.perform(get("/api/users/1/posts")).andExpect(status().isOk());
        mockMvc.perform(get("/api/users/1/rating-stats")).andExpect(status().isOk());
    }

    @Test
    void 취향_일치는_공개_사용자_경로와_달리_로그인이_필요하다() throws Exception {
        mockMvc.perform(get("/api/users/1/taste-match"))
                .andExpect(status().isUnauthorized())
                .andExpect(jsonPath("$.code").value("UNAUTHORIZED"));
        verifyNoInteractions(tasteMatchService);

        UsernamePasswordAuthenticationToken viewer = roleAuthentication(
                new AuthUser(5L, "listener", UserRole.USER, false));
        mockMvc.perform(get("/api/users/1/taste-match").with(authentication(viewer))).andExpect(status().isOk());
        verify(tasteMatchService).getMatch(5L, 1L);
    }

    @Test
    void 최애_조회는_로그인이_필요_없고_교체는_로그인이_필요하다() throws Exception {
        when(profilePickService.getPicks(any())).thenReturn(List.of());

        mockMvc.perform(get("/api/users/1/picks")).andExpect(status().isOk());
        mockMvc.perform(put("/api/users/me/picks")
                        .contentType("application/json")
                        .content("[]"))
                .andExpect(status().isUnauthorized())
                .andExpect(jsonPath("$.code").value("UNAUTHORIZED"));

        verify(profilePickService, never()).replacePicks(any(), any());
    }

    @Test
    void 팔로워와_팔로잉_목록은_로그인이_필요_없다() throws Exception {
        when(followService.getFollowers(any(), anyInt(), anyInt(), any())).thenReturn(Page.empty());
        when(followService.getFollowing(any(), anyInt(), anyInt(), any())).thenReturn(Page.empty());

        mockMvc.perform(get("/api/users/1/followers")).andExpect(status().isOk());
        mockMvc.perform(get("/api/users/1/following")).andExpect(status().isOk());
    }

    @Test
    void 팔로우와_언팔로우는_로그인이_필요하다() throws Exception {
        mockMvc.perform(put("/api/users/1/follow"))
                .andExpect(status().isUnauthorized())
                .andExpect(jsonPath("$.code").value("UNAUTHORIZED"));
        mockMvc.perform(delete("/api/users/1/follow")).andExpect(status().isUnauthorized());

        verifyNoInteractions(followService);
    }

    @Test
    void 사용자_활동은_로그인이_필요_없고_내_피드는_로그인이_필요하다() throws Exception {
        when(feedService.getUserActivities(any(), any(), any(), anyInt()))
                .thenReturn(new FeedPageResponseDto(List.of(), null));

        when(feedService.getFoldedReviews(any(), any(), any(), any(), any(), anyInt()))
                .thenReturn(new FeedPageResponseDto(List.of(), null));

        mockMvc.perform(get("/api/users/1/activities")).andExpect(status().isOk());
        // 로그인 없이 보는 리뷰 화면에서 접은 글을 펼칠 때 사용
        mockMvc.perform(get("/api/reviews/folded?actorId=1&date=2026-12-20&after=9")).andExpect(status().isOk());
        mockMvc.perform(get("/api/feed"))
                .andExpect(status().isUnauthorized())
                .andExpect(jsonPath("$.code").value("UNAUTHORIZED"));

        mockMvc.perform(get("/api/feed/all"))
                .andExpect(status().isUnauthorized())
                .andExpect(jsonPath("$.code").value("UNAUTHORIZED"));

        mockMvc.perform(get("/api/feed/ratings?actorId=1&date=2026-12-20"))
                .andExpect(status().isUnauthorized())
                .andExpect(jsonPath("$.code").value("UNAUTHORIZED"));

        verify(feedService, never()).getFeed(any(), any(), anyInt());
        verify(feedService, never()).getAllFeed(any(), any(), anyInt());
        verify(feedService, never()).getRatings(any(), any(), any(), any(), anyInt());
    }

    @Test
    void 회원_검색과_목록은_로그인이_필요_없고_변경_메서드는_로그인이_필요하다() throws Exception {
        when(memberService.search(any(), anyInt(), any(), any())).thenReturn(List.of());
        when(memberService.getMembers(any(), any(), anyInt(), anyInt(), any(), any()))
                .thenReturn(new MemberPageResponseDto(List.of(), 0, 20, 0, 0));

        mockMvc.perform(get("/api/users/search").param("q", "a")).andExpect(status().isOk());
        mockMvc.perform(get("/api/users").param("sort", "followers")).andExpect(status().isOk());
        mockMvc.perform(post("/api/users")).andExpect(status().isUnauthorized());
        mockMvc.perform(delete("/api/users/search")).andExpect(status().isUnauthorized());
    }

    @Test
    void 사용자_이름_확인은_로그인이_필요_없고_이름_변경은_로그인이_필요하다() throws Exception {
        when(usernameService.availability(any(), any(), any()))
                .thenReturn(new UsernameAvailabilityResponseDto(true, null, null));

        mockMvc.perform(get("/api/users/username-availability").param("username", "새이름"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.available").value(true));
        mockMvc.perform(post("/api/users/username-availability")).andExpect(status().isUnauthorized());
        mockMvc.perform(put("/api/users/me/username")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"username\":\"새이름\"}"))
                .andExpect(status().isUnauthorized());
        verifyNoInteractions(userService);
    }

    @Test
    void 팔로우_추천은_로그인이_필요하다() throws Exception {
        mockMvc.perform(get("/api/users/me/follow-suggestions"))
                .andExpect(status().isUnauthorized())
                .andExpect(jsonPath("$.code").value("UNAUTHORIZED"));

        verifyNoInteractions(followSuggestionService);
    }

    @Test
    void 디깅_세션은_로그인이_필요하고_이메일_인증_전_계정도_조회는_통과한다() throws Exception {
        mockMvc.perform(get("/api/dig/session"))
                .andExpect(status().isUnauthorized())
                .andExpect(jsonPath("$.code").value("UNAUTHORIZED"));
        mockMvc.perform(get("/api/dig/session").param("seed", "artist:1"))
                .andExpect(status().isUnauthorized());
        verifyNoInteractions(digSessionService);

        UsernamePasswordAuthenticationToken pending = roleAuthentication(
                new AuthUser(5L, "listener", UserRole.USER, true));
        mockMvc.perform(get("/api/dig/session").with(authentication(pending))).andExpect(status().isOk());
        verify(digSessionService).getTasteSession(5L, DigSessionService.DEFAULT_SIZE);
    }

    @Test
    void 디깅_판단_저장과_되돌리기는_로그인과_이메일_인증이_필요하다() throws Exception {
        String body = "{\"action\":\"SAVE\",\"source\":\"CHART\"}";
        mockMvc.perform(put("/api/dig/feedback/1").contentType(MediaType.APPLICATION_JSON).content(body))
                .andExpect(status().isUnauthorized());
        mockMvc.perform(delete("/api/dig/feedback/1")).andExpect(status().isUnauthorized());

        UsernamePasswordAuthenticationToken pending = roleAuthentication(
                new AuthUser(5L, "listener", UserRole.USER, true));
        mockMvc.perform(put("/api/dig/feedback/1").with(authentication(pending))
                        .contentType(MediaType.APPLICATION_JSON).content(body))
                .andExpect(status().isForbidden())
                .andExpect(jsonPath("$.code").value("EMAIL_NOT_VERIFIED"));
        mockMvc.perform(delete("/api/dig/feedback/1").with(authentication(pending)))
                .andExpect(status().isForbidden())
                .andExpect(jsonPath("$.code").value("EMAIL_NOT_VERIFIED"));
        verifyNoInteractions(digFeedbackService);

        UsernamePasswordAuthenticationToken verified = roleAuthentication(
                new AuthUser(5L, "listener", UserRole.USER, false));
        mockMvc.perform(put("/api/dig/feedback/1").with(authentication(verified))
                        .contentType(MediaType.APPLICATION_JSON).content(body))
                .andExpect(status().isOk());
        mockMvc.perform(delete("/api/dig/feedback/1").with(authentication(verified)))
                .andExpect(status().isNoContent());
        verify(digFeedbackService).save(eq(5L), eq(1L), any());
        verify(digFeedbackService).undo(5L, 1L);
    }

    @Test
    void 주간_디깅_생성은_로그인과_이메일_인증이_필요하다() throws Exception {
        mockMvc.perform(post("/api/dig/weekly"))
                .andExpect(status().isUnauthorized())
                .andExpect(jsonPath("$.code").value("UNAUTHORIZED"));

        UsernamePasswordAuthenticationToken pending = roleAuthentication(
                new AuthUser(5L, "listener", UserRole.USER, true));
        mockMvc.perform(post("/api/dig/weekly").with(authentication(pending)))
                .andExpect(status().isForbidden())
                .andExpect(jsonPath("$.code").value("EMAIL_NOT_VERIFIED"));
        verifyNoInteractions(weeklyDigService);

        UsernamePasswordAuthenticationToken verified = roleAuthentication(
                new AuthUser(5L, "listener", UserRole.USER, false));
        mockMvc.perform(post("/api/dig/weekly").with(authentication(verified))).andExpect(status().isOk());
        verify(weeklyDigService).open(5L);
    }

    @Test
    void 홈의_주간_디깅_준비는_로그인과_이메일_인증이_필요하다() throws Exception {
        mockMvc.perform(post("/api/dig/weekly/prepare"))
                .andExpect(status().isUnauthorized())
                .andExpect(jsonPath("$.code").value("UNAUTHORIZED"));

        UsernamePasswordAuthenticationToken pending = roleAuthentication(
                new AuthUser(5L, "listener", UserRole.USER, true));
        mockMvc.perform(post("/api/dig/weekly/prepare").with(authentication(pending)))
                .andExpect(status().isForbidden())
                .andExpect(jsonPath("$.code").value("EMAIL_NOT_VERIFIED"));
        verifyNoInteractions(weeklyDigService);

        UsernamePasswordAuthenticationToken verified = roleAuthentication(
                new AuthUser(5L, "listener", UserRole.USER, false));
        mockMvc.perform(post("/api/dig/weekly/prepare").with(authentication(verified))).andExpect(status().isOk());
        verify(weeklyDigService).prepareSummary(5L);
    }

    @Test
    void 주간_디깅_조회와_요약은_로그인이_필요하고_이메일_인증_전에도_볼_수_있다() throws Exception {
        mockMvc.perform(get("/api/dig/weekly/current"))
                .andExpect(status().isUnauthorized())
                .andExpect(jsonPath("$.code").value("UNAUTHORIZED"));
        mockMvc.perform(get("/api/dig/weekly/summary"))
                .andExpect(status().isUnauthorized())
                .andExpect(jsonPath("$.code").value("UNAUTHORIZED"));
        verifyNoInteractions(weeklyDigService);

        UsernamePasswordAuthenticationToken pending = roleAuthentication(
                new AuthUser(5L, "listener", UserRole.USER, true));
        mockMvc.perform(get("/api/dig/weekly/current").with(authentication(pending))).andExpect(status().isOk());
        mockMvc.perform(get("/api/dig/weekly/summary").with(authentication(pending))).andExpect(status().isOk());
        verify(weeklyDigService).getCurrent(5L);
        verify(weeklyDigService).getSummary(5L);
    }

    @Test
    void 디깅한_곡_목록은_로그인이_필요하고_이메일_인증_전에도_볼_수_있다() throws Exception {
        mockMvc.perform(get("/api/dig/saved"))
                .andExpect(status().isUnauthorized())
                .andExpect(jsonPath("$.code").value("UNAUTHORIZED"));
        verifyNoInteractions(digFeedbackService);

        UsernamePasswordAuthenticationToken pending = roleAuthentication(
                new AuthUser(5L, "listener", UserRole.USER, true));
        mockMvc.perform(get("/api/dig/saved").with(authentication(pending))).andExpect(status().isOk());
        verify(digFeedbackService).getSaved(5L, 0, 24);
    }

    @Test
    void 본인_전용_사용자_API는_계속_로그인이_필요하다() throws Exception {
        mockMvc.perform(get("/api/users/me/reviews")).andExpect(status().isUnauthorized());
        mockMvc.perform(get("/api/users/me/rating-stats")).andExpect(status().isUnauthorized());
        mockMvc.perform(get("/api/users/me/listen-later")).andExpect(status().isUnauthorized());
        mockMvc.perform(get("/api/users/me/liked-songs")).andExpect(status().isUnauthorized());
        mockMvc.perform(get("/api/users/me/posts")).andExpect(status().isUnauthorized());
    }

    @Test
    void 선호_장르_목록은_비로그인도_조회할_수_있다() throws Exception {
        mockMvc.perform(get("/api/genres/preferred"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$[0].code").value("KPOP"));
    }

    @Test
    void 선호_장르_저장과_온보딩_완료는_로그인이_필요하다() throws Exception {
        mockMvc.perform(put("/api/users/me/genres")
                        .contentType("application/json")
                        .content("{\"genres\":[]}"))
                .andExpect(status().isUnauthorized());
        mockMvc.perform(post("/api/users/me/onboarding/complete")).andExpect(status().isUnauthorized());
    }

    @Test
    @WithMockUser
    void 로그인해도_곡을_직접_등록할_수_없다() throws Exception {
        mockMvc.perform(post("/api/songs")
                        .contentType("application/json")
                        .content("{}"))
                .andExpect(status().isForbidden())
                .andExpect(jsonPath("$.code").value("FORBIDDEN"));
    }

    @Test
    @WithMockUser
    void 제거된_폼_등록_경로로는_곡을_만들_수_없다() throws Exception {
        mockMvc.perform(post("/songs/new")
                        .param("title", "제목")
                        .param("artist", "가수")
                        .param("genre", "록")
                        .param("releaseYear", "2000"))
                .andExpect(status().isNotFound());

        verifyNoInteractions(songService);
    }

    @Test
    void 비로그인_사용자도_리스트_목록과_검색과_상세와_댓글을_조회할_수_있다() throws Exception {
        mockMvc.perform(get("/api/lists")).andExpect(status().isOk());
        mockMvc.perform(get("/api/lists/search").param("q", "인디")).andExpect(status().isOk());
        mockMvc.perform(get("/api/lists/1")).andExpect(status().isOk());
        mockMvc.perform(get("/api/lists/1/comments")).andExpect(status().isOk());
        mockMvc.perform(get("/api/users/1/lists")).andExpect(status().isOk());
        mockMvc.perform(get("/api/songs/1/lists")).andExpect(status().isOk());
        mockMvc.perform(get("/api/albums/1/lists")).andExpect(status().isOk());
        mockMvc.perform(get("/api/artists/{artistName}/lists", "oasis").param("artistId", "1"))
                .andExpect(status().isOk());
    }

    @Test
    void 리스트_쓰기와_좋아요와_내_리스트_조회는_로그인이_필요하다() throws Exception {
        mockMvc.perform(post("/api/lists").contentType("application/json").content("{\"title\":\"제목\"}"))
                .andExpect(status().isUnauthorized());
        mockMvc.perform(put("/api/lists/1").contentType("application/json").content("{\"title\":\"제목\"}"))
                .andExpect(status().isUnauthorized());
        mockMvc.perform(delete("/api/lists/1")).andExpect(status().isUnauthorized());
        mockMvc.perform(post("/api/lists/1/items").contentType("application/json")
                        .content("{\"type\":\"SONG\",\"itunesId\":1}"))
                .andExpect(status().isUnauthorized());
        mockMvc.perform(put("/api/lists/1/items").contentType("application/json").content("[]"))
                .andExpect(status().isUnauthorized());
        mockMvc.perform(post("/api/lists/1/like")).andExpect(status().isUnauthorized());
        mockMvc.perform(get("/api/users/me/lists")).andExpect(status().isUnauthorized());
        mockMvc.perform(post("/api/lists/1/comments").contentType("application/json")
                        .content("{\"comment\":\"댓글\"}"))
                .andExpect(status().isUnauthorized());
        mockMvc.perform(put("/api/lists/1/comments/1").contentType("application/json")
                        .content("{\"comment\":\"댓글\"}"))
                .andExpect(status().isUnauthorized());
        mockMvc.perform(delete("/api/lists/1/comments/1")).andExpect(status().isUnauthorized());

        verifyNoInteractions(musicListService, musicListItemService, musicListCommentService);
    }

    @Test
    void 게시글_댓글_좋아요는_로그인이_필요하고_반영된_상태와_개수를_돌려준다() throws Exception {
        mockMvc.perform(post("/api/board/1/comments/2/like"))
                .andExpect(status().isUnauthorized());
        verifyNoInteractions(postCommentService);

        AuthUser principal = new AuthUser(7L, "listener");
        when(postCommentService.toggleCommentLike(2L, 7L)).thenReturn(new PostCommentLikeResponseDto(true, 4));

        mockMvc.perform(post("/api/board/1/comments/2/like")
                        .with(authentication(new UsernamePasswordAuthenticationToken(principal, null, List.of()))))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.liked").value(true))
                .andExpect(jsonPath("$.likeCount").value(4));
    }

    @Test
    void 비로그인_사용자도_리뷰_상세와_리뷰_댓글을_조회할_수_있다() throws Exception {
        mockMvc.perform(get("/api/reviews/1")).andExpect(status().isOk());
        mockMvc.perform(get("/api/reviews/1/comments")).andExpect(status().isOk());

        verify(reviewService).getReviewDetail(1L, null);
    }

    @Test
    void 리뷰_댓글_쓰기와_수정과_삭제는_로그인이_필요하다() throws Exception {
        mockMvc.perform(post("/api/reviews/1/comments").contentType("application/json")
                        .content("{\"comment\":\"댓글\"}"))
                .andExpect(status().isUnauthorized());
        mockMvc.perform(put("/api/reviews/1/comments/1").contentType("application/json")
                        .content("{\"comment\":\"댓글\"}"))
                .andExpect(status().isUnauthorized());
        mockMvc.perform(delete("/api/reviews/1/comments/1")).andExpect(status().isUnauthorized());

        verifyNoInteractions(reviewCommentService);
    }

    @Test
    void 비로그인_사용자도_커뮤니티_순위를_조회할_수_있다() throws Exception {
        mockMvc.perform(get("/api/rankings").param("type", "ALBUM")).andExpect(status().isOk());

        verify(rankingService).getRankings(eq("ALBUM"), any(), any(), any(), any(), anyInt(), anyInt());
    }

    @Test
    void 순위_조회_외의_메서드는_로그인이_필요하다() throws Exception {
        mockMvc.perform(post("/api/rankings")).andExpect(status().isUnauthorized());
        mockMvc.perform(put("/api/rankings")).andExpect(status().isUnauthorized());
        mockMvc.perform(delete("/api/rankings")).andExpect(status().isUnauthorized());

        verifyNoInteractions(rankingService);
    }

    @Test
    void 알림_API는_모두_로그인이_필요하다() throws Exception {
        mockMvc.perform(get("/api/notifications"))
                .andExpect(status().isUnauthorized())
                .andExpect(jsonPath("$.code").value("UNAUTHORIZED"));
        mockMvc.perform(get("/api/notifications/unread-count")).andExpect(status().isUnauthorized());
        mockMvc.perform(post("/api/notifications/read-all")).andExpect(status().isUnauthorized());
        mockMvc.perform(put("/api/notifications/read-all")).andExpect(status().isUnauthorized());
        mockMvc.perform(delete("/api/notifications/1")).andExpect(status().isUnauthorized());

        verifyNoInteractions(notificationInboxService);
    }

    @Test
    void 로그인한_사용자는_자기_알림을_조회하고_읽음_처리할_수_있다() throws Exception {
        AuthUser principal = new AuthUser(7L, "listener");
        when(notificationInboxService.getNotifications(eq(7L), any(), anyInt()))
                .thenReturn(new NotificationPageResponseDto(List.of(), null));
        when(notificationInboxService.countUnread(7L)).thenReturn(new UnreadCountResponseDto(3));

        mockMvc.perform(get("/api/notifications")
                        .with(authentication(new UsernamePasswordAuthenticationToken(principal, null, List.of()))))
                .andExpect(status().isOk());
        mockMvc.perform(get("/api/notifications/unread-count")
                        .with(authentication(new UsernamePasswordAuthenticationToken(principal, null, List.of()))))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.count").value(3));
        mockMvc.perform(post("/api/notifications/read-all")
                        .with(authentication(new UsernamePasswordAuthenticationToken(principal, null, List.of()))))
                .andExpect(status().isNoContent());

        verify(notificationInboxService).markAllRead(7L);
    }

    @Test
    void 들은_기록과_나중에_듣기_목록은_비로그인도_조회할_수_있다() throws Exception {
        mockMvc.perform(get("/api/users/1/listens")).andExpect(status().isOk());
        mockMvc.perform(get("/api/users/1/listen-later")).andExpect(status().isOk());
    }

    @Test
    void 들은_기록과_나중에_듣기_변경은_로그인이_필요하다() throws Exception {
        mockMvc.perform(post("/api/listens")
                        .contentType("application/json")
                        .content("{\"type\":\"song\",\"itunesId\":1,\"listenedOn\":\"2026-11-30\"}"))
                .andExpect(status().isUnauthorized());
        mockMvc.perform(put("/api/listens/1")
                        .contentType("application/json")
                        .content("{\"listenedOn\":\"2026-11-30\"}"))
                .andExpect(status().isUnauthorized());
        mockMvc.perform(delete("/api/listens/1")).andExpect(status().isUnauthorized());
        mockMvc.perform(put("/api/users/me/listen-later/song/1")).andExpect(status().isUnauthorized());
        mockMvc.perform(delete("/api/users/me/listen-later/album/1")).andExpect(status().isUnauthorized());

        verifyNoInteractions(listenService, listenLaterService);
    }

    @Test
    void 로그인한_사용자는_나중에_듣기를_담고_뺄_수_있다() throws Exception {
        AuthUser principal = new AuthUser(7L, "listener");

        mockMvc.perform(put("/api/users/me/listen-later/song/1")
                        .with(authentication(new UsernamePasswordAuthenticationToken(principal, null, List.of()))))
                .andExpect(status().isNoContent());
        mockMvc.perform(delete("/api/users/me/listen-later/album/2")
                        .with(authentication(new UsernamePasswordAuthenticationToken(principal, null, List.of()))))
                .andExpect(status().isNoContent());

        verify(listenLaterService).add(7L, ReviewTargetType.SONG, 1L);
        verify(listenLaterService).remove(7L, ReviewTargetType.ALBUM, 2L);
    }

    @Test
    void 아티스트_내_상태는_로그인이_필요하고_로그인하면_조회와_담기가_된다() throws Exception {
        mockMvc.perform(get("/api/users/me/artists/1/status"))
                .andExpect(status().isUnauthorized())
                .andExpect(jsonPath("$.code").value("UNAUTHORIZED"));
        mockMvc.perform(put("/api/users/me/listen-later/artist/1")).andExpect(status().isUnauthorized());
        verifyNoInteractions(listenLaterService);

        AuthUser principal = new AuthUser(7L, "listener");
        mockMvc.perform(get("/api/users/me/artists/1/status")
                        .with(authentication(new UsernamePasswordAuthenticationToken(principal, null, List.of()))))
                .andExpect(status().isOk());
        mockMvc.perform(put("/api/users/me/listen-later/artist/1")
                        .with(authentication(new UsernamePasswordAuthenticationToken(principal, null, List.of()))))
                .andExpect(status().isNoContent());

        verify(listenLaterService).getArtistStatus(7L, 1L);
        verify(listenLaterService).add(7L, ReviewTargetType.ARTIST, 1L);
    }

    @Test
    void 나중에_듣기_대상_종류가_올바르지_않으면_400이다() throws Exception {
        AuthUser principal = new AuthUser(7L, "listener");

        mockMvc.perform(put("/api/users/me/listen-later/video/1")
                        .with(authentication(new UsernamePasswordAuthenticationToken(principal, null, List.of()))))
                .andExpect(status().isBadRequest());

        verifyNoInteractions(listenLaterService);
    }

    @Test
    void 제거된_화면_경로는_비로그인_사용자에게_열려_있지_않다() throws Exception {
        mockMvc.perform(get("/"))
                .andExpect(status().isUnauthorized());
        mockMvc.perform(get("/view/auth/login"))
                .andExpect(status().isUnauthorized());
    }

    @Test
    void 로그인과_가입은_인증_없이_접근할_수_있다() throws Exception {
        when(authService.login(any(), any(), any())).thenReturn(new AuthResult(
                AuthResponseDto.bearer("access", 900, new AuthUserDto(1L, "listener", UserRole.USER, true, "listener@mail.test", true, true, List.of(), null, false)), "refresh-raw"));

        mockMvc.perform(post("/api/auth/login").contentType("application/json")
                        .content("{\"username\":\"listener\",\"password\":\"password-1\"}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.user.username").value("listener"))
                .andExpect(header().string(HttpHeaders.SET_COOKIE, containsString("wavespace_rt=refresh-raw")))
                .andExpect(header().string(HttpHeaders.SET_COOKIE, containsString("HttpOnly")))
                .andExpect(header().string(HttpHeaders.SET_COOKIE, containsString("SameSite=Strict")))
                .andExpect(header().string(HttpHeaders.SET_COOKIE, containsString("Path=/api/auth")));
        mockMvc.perform(post("/api/auth/signup").contentType("application/json")
                        .content("{\"username\":\"listener\",\"password\":\"password-1\",\"email\":\"listener@mail.test\","
                                + "\"agreements\":{\"terms\":true,\"privacy\":true,\"age14\":true}}"))
                .andExpect(status().isCreated());
    }

    @Test
    void 이메일_인증과_비밀번호_재설정은_로그인_없이_접근할_수_있다() throws Exception {
        mockMvc.perform(post("/api/auth/email/verify").contentType("application/json")
                        .content("{\"token\":\"raw-token\"}"))
                .andExpect(status().isNoContent());
        mockMvc.perform(post("/api/auth/password-reset/request").contentType("application/json")
                        .content("{\"email\":\"listener@mail.test\"}"))
                .andExpect(status().isAccepted());
        mockMvc.perform(post("/api/auth/password-reset/confirm").contentType("application/json")
                        .content("{\"token\":\"raw-token\",\"newPassword\":\"new-password-1\"}"))
                .andExpect(status().isNoContent());

        verify(emailVerificationService).verify("raw-token");
        verify(passwordResetService).request(eq("listener@mail.test"), any());
        verify(passwordResetService).confirm("raw-token", "new-password-1");
    }

    @Test
    void 가입은_이메일과_세_가지_동의가_모두_있어야_한다() throws Exception {
        String agreed = "\"agreements\":{\"terms\":true,\"privacy\":true,\"age14\":true}";
        List<String> invalid = List.of(
                "{\"username\":\"listener\",\"password\":\"password-1\"," + agreed + "}",
                "{\"username\":\"listener\",\"password\":\"password-1\",\"email\":\"not-an-email\"," + agreed + "}",
                "{\"username\":\"listener\",\"password\":\"password-1\",\"email\":\"listener@mail.test\"}",
                "{\"username\":\"listener\",\"password\":\"password-1\",\"email\":\"listener@mail.test\","
                        + "\"agreements\":{\"terms\":true,\"privacy\":true,\"age14\":false}}",
                "{\"username\":\"listener\",\"password\":\"password-1\",\"email\":\"listener@mail.test\","
                        + "\"agreements\":{\"terms\":false,\"privacy\":true,\"age14\":true}}",
                "{\"username\":\"listener\",\"password\":\"password-1\",\"email\":\"listener@mail.test\","
                        + "\"agreements\":{\"terms\":true,\"privacy\":false,\"age14\":true}}");
        for (String body : invalid) {
            mockMvc.perform(post("/api/auth/signup").contentType("application/json").content(body))
                    .andExpect(status().isBadRequest())
                    .andExpect(jsonPath("$.code").value("BAD_REQUEST"));
        }

        verifyNoInteractions(authService);
    }

    @Test
    void 이메일_변경과_인증_재발송은_로그인이_필요하다() throws Exception {
        mockMvc.perform(put("/api/users/me/email").contentType("application/json")
                        .content("{\"email\":\"new@mail.test\",\"currentPassword\":\"password-1\"}"))
                .andExpect(status().isUnauthorized())
                .andExpect(jsonPath("$.code").value("UNAUTHORIZED"));
        mockMvc.perform(post("/api/users/me/email/verification"))
                .andExpect(status().isUnauthorized());

        verifyNoInteractions(emailVerificationService);
    }

    @Test
    void 로그인한_사용자는_이메일을_바꾸고_인증_메일을_다시_받을_수_있다() throws Exception {
        AuthUser principal = new AuthUser(5L, "listener");

        mockMvc.perform(put("/api/users/me/email")
                        .with(authentication(new UsernamePasswordAuthenticationToken(principal, null, List.of())))
                        .contentType("application/json")
                        .content("{\"email\":\"New@Mail.test\",\"currentPassword\":\"password-1\"}"))
                .andExpect(status().isAccepted());
        mockMvc.perform(post("/api/users/me/email/verification")
                        .with(authentication(new UsernamePasswordAuthenticationToken(principal, null, List.of()))))
                .andExpect(status().isAccepted());

        verify(emailVerificationService).changeEmail(eq(5L), eq("New@Mail.test"), eq("password-1"), any());
        verify(emailVerificationService).resend(eq(5L), any());
    }

    @Test
    void 이메일_인증_전_계정은_변경_요청이_403이고_조회와_계정_조치는_통과한다() throws Exception {
        UsernamePasswordAuthenticationToken pending = roleAuthentication(
                new AuthUser(5L, "listener", UserRole.USER, true));

        mockMvc.perform(post("/api/users/me/onboarding/complete").with(authentication(pending)))
                .andExpect(status().isForbidden())
                .andExpect(jsonPath("$.code").value("EMAIL_NOT_VERIFIED"));
        mockMvc.perform(post("/api/reviews/1/comments").with(authentication(pending))
                        .contentType("application/json")
                        .content("{\"content\":\"좋아요\"}"))
                .andExpect(status().isForbidden())
                .andExpect(jsonPath("$.code").value("EMAIL_NOT_VERIFIED"));
        verify(userService, never()).completeOnboarding(any());
        verifyNoInteractions(reviewCommentService);

        mockMvc.perform(get("/api/users/me").with(authentication(pending))).andExpect(status().isOk());
        mockMvc.perform(post("/api/users/me/email/verification").with(authentication(pending)))
                .andExpect(status().isAccepted());
        mockMvc.perform(put("/api/users/me/email").with(authentication(pending))
                        .contentType("application/json")
                        .content("{\"email\":\"new@mail.test\",\"currentPassword\":\"password-1\"}"))
                .andExpect(status().isAccepted());
        mockMvc.perform(post("/api/users/me/sessions/revoke-all").with(authentication(pending)))
                .andExpect(status().isNoContent());
    }

    @Test
    void 이메일_변경은_올바른_주소만_받는다() throws Exception {
        AuthUser principal = new AuthUser(5L, "listener");

        mockMvc.perform(put("/api/users/me/email")
                        .with(authentication(new UsernamePasswordAuthenticationToken(principal, null, List.of())))
                        .contentType("application/json")
                        .content("{\"email\":\"no-at-sign\",\"currentPassword\":\"password-1\"}"))
                .andExpect(status().isBadRequest());

        verifyNoInteractions(emailVerificationService);
    }

    @Test
    void 비밀번호_재설정은_새_비밀번호_규칙을_적용한다() throws Exception {
        mockMvc.perform(post("/api/auth/password-reset/confirm").contentType("application/json")
                        .content("{\"token\":\"raw-token\",\"newPassword\":\"short\"}"))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.message").value("비밀번호는 8~72자로 입력해주세요."));
        mockMvc.perform(post("/api/auth/password-reset/request").contentType("application/json")
                        .content("{\"email\":\"not-an-email\"}"))
                .andExpect(status().isBadRequest());

        verifyNoInteractions(passwordResetService);
    }

    @Test
    void 갱신과_로그아웃은_허용된_Origin이면_로그인_없이_서비스까지_도달한다() throws Exception {
        when(authService.refresh(any(), any(), any()))
                .thenThrow(new BusinessException(ErrorCode.UNAUTHORIZED, RefreshTokenService.INVALID_SESSION_MESSAGE));

        mockMvc.perform(post("/api/auth/refresh").header(HttpHeaders.ORIGIN, "http://localhost:5173"))
                .andExpect(status().isUnauthorized())
                .andExpect(jsonPath("$.message").value(RefreshTokenService.INVALID_SESSION_MESSAGE))
                .andExpect(header().string(HttpHeaders.SET_COOKIE, containsString("Max-Age=0")));
        mockMvc.perform(post("/api/auth/logout").header(HttpHeaders.ORIGIN, "http://localhost:5173"))
                .andExpect(status().isNoContent())
                .andExpect(header().string(HttpHeaders.SET_COOKIE, containsString("Max-Age=0")));
    }

    @Test
    void 갱신과_로그아웃은_Origin이_없거나_허용되지_않으면_서비스에_닿기_전에_403이다() throws Exception {
        mockMvc.perform(post("/api/auth/refresh"))
                .andExpect(status().isForbidden())
                .andExpect(jsonPath("$.code").value("FORBIDDEN"));
        mockMvc.perform(post("/api/auth/refresh").header(HttpHeaders.ORIGIN, "http://evil.example"))
                .andExpect(status().isForbidden());
        mockMvc.perform(post("/api/auth/logout")).andExpect(status().isForbidden());
        mockMvc.perform(post("/api/auth/logout").header(HttpHeaders.ORIGIN, "http://evil.example"))
                .andExpect(status().isForbidden());

        verifyNoInteractions(authService);
    }

    @Test
    void Origin_검사는_로그인과_가입에는_적용되지_않는다() throws Exception {
        when(authService.login(any(), any(), any())).thenReturn(new AuthResult(
                AuthResponseDto.bearer("access", 900, new AuthUserDto(1L, "listener", UserRole.USER, false, null, false, true, List.of(), null, false)), "refresh-raw"));

        mockMvc.perform(post("/api/auth/login").contentType("application/json")
                        .content("{\"username\":\"listener\",\"password\":\"password-1\"}"))
                .andExpect(status().isOk());
    }

    @Test
    void 유예_구간의_갱신_응답은_쿠키를_새로_심지_않는다() throws Exception {
        when(authService.refresh(any(), any(), any())).thenReturn(new AuthResult(
                AuthResponseDto.bearer("access", 900, new AuthUserDto(1L, "listener", UserRole.USER, true, "listener@mail.test", true, true, List.of(), null, false)), null));

        mockMvc.perform(post("/api/auth/refresh").header(HttpHeaders.ORIGIN, "http://localhost:5173"))
                .andExpect(status().isOk())
                .andExpect(header().doesNotExist(HttpHeaders.SET_COOKIE));
    }

    @Test
    void 횟수_제한_초과는_429와_Retry_After와_기존_오류_형식으로_응답한다() throws Exception {
        when(authService.login(any(), any(), any())).thenThrow(new RateLimitExceededException(42));

        mockMvc.perform(post("/api/auth/login").contentType("application/json")
                        .content("{\"username\":\"listener\",\"password\":\"password-1\"}"))
                .andExpect(status().isTooManyRequests())
                .andExpect(header().string(HttpHeaders.RETRY_AFTER, "42"))
                .andExpect(jsonPath("$.code").value("TOO_MANY_REQUESTS"))
                .andExpect(jsonPath("$.message").value(RateLimitExceededException.MESSAGE))
                .andExpect(header().string(HttpHeaders.SET_COOKIE, not(containsString("wavespace_rt"))));
    }

    @Test
    void 켜진_소셜_로그인_제공자_목록은_로그인_없이_조회할_수_있다() throws Exception {
        when(socialAuthService.enabledProviderNames()).thenReturn(List.of("google", "naver"));

        mockMvc.perform(get("/api/auth/providers"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$[0]").value("google"))
                .andExpect(jsonPath("$[1]").value("naver"));
    }

    @Test
    void 소셜_가입_대기_정보는_로그인_없이_가입_쿠키로_조회한다() throws Exception {
        when(socialSignupService.pending("ticket-raw"))
                .thenReturn(new SocialPendingResponseDto("google", "a@mail.test"));

        mockMvc.perform(get("/api/auth/social/pending").cookie(new Cookie(SocialCookies.SIGNUP_COOKIE, "ticket-raw")))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.provider").value("google"))
                .andExpect(jsonPath("$.email").value("a@mail.test"));
    }

    @Test
    void 가입_쿠키가_없거나_만료되면_404와_함께_쿠키를_지운다() throws Exception {
        when(socialSignupService.pending(any()))
                .thenThrow(new BusinessException(ErrorCode.NOT_FOUND, "가입 정보가 만료되었습니다."));

        mockMvc.perform(get("/api/auth/social/pending"))
                .andExpect(status().isNotFound())
                .andExpect(jsonPath("$.code").value("NOT_FOUND"))
                .andExpect(header().string(HttpHeaders.SET_COOKIE, containsString("wavespace_social_signup=")))
                .andExpect(header().string(HttpHeaders.SET_COOKIE, containsString("Max-Age=0")));
    }

    @Test
    void 소셜_가입_완료는_허용된_Origin에서만_서비스에_닿고_쿠키를_바꾼다() throws Exception {
        String body = "{\"username\":\"listener\",\"agreements\":{\"terms\":true,\"privacy\":true,\"age14\":true}}";
        when(socialSignupService.complete(eq("ticket-raw"), any(), any(), any())).thenReturn(new AuthResult(
                AuthResponseDto.bearer("access", 900, new AuthUserDto(1L, "listener", UserRole.USER, false, null, false, false, List.of("google"), null, false)),
                "refresh-raw"));

        mockMvc.perform(post("/api/auth/social/signup").contentType("application/json").content(body)
                        .cookie(new Cookie(SocialCookies.SIGNUP_COOKIE, "ticket-raw")))
                .andExpect(status().isForbidden());
        mockMvc.perform(post("/api/auth/social/signup").contentType("application/json").content(body)
                        .header(HttpHeaders.ORIGIN, "http://evil.example")
                        .cookie(new Cookie(SocialCookies.SIGNUP_COOKIE, "ticket-raw")))
                .andExpect(status().isForbidden());
        verifyNoInteractions(socialSignupService);

        mockMvc.perform(post("/api/auth/social/signup").contentType("application/json").content(body)
                        .header(HttpHeaders.ORIGIN, "http://localhost:5173")
                        .cookie(new Cookie(SocialCookies.SIGNUP_COOKIE, "ticket-raw")))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.user.hasPassword").value(false))
                .andExpect(jsonPath("$.user.linkedProviders[0]").value("google"))
                .andExpect(header().stringValues(HttpHeaders.SET_COOKIE,
                        hasItems(containsString("wavespace_rt=refresh-raw"),
                                containsString("wavespace_social_signup=; Path=/api/auth/social; Max-Age=0"))));
    }

    @Test
    void 소셜_가입은_아이디_규칙과_세_가지_동의를_모두_요구한다() throws Exception {
        List<String> invalid = List.of(
                "{\"username\":\"a\",\"agreements\":{\"terms\":true,\"privacy\":true,\"age14\":true}}",
                "{\"username\":\"listener\"}",
                "{\"username\":\"listener\",\"agreements\":{\"terms\":true,\"privacy\":false,\"age14\":true}}");

        for (String body : invalid) {
            mockMvc.perform(post("/api/auth/social/signup").contentType("application/json").content(body)
                            .header(HttpHeaders.ORIGIN, "http://localhost:5173"))
                    .andExpect(status().isBadRequest());
        }

        verifyNoInteractions(socialSignupService);
    }

    @Test
    void 소셜_연결_티켓_발급과_연결_해제는_로그인이_필요하다() throws Exception {
        mockMvc.perform(post("/api/users/me/identities/link-ticket"))
                .andExpect(status().isUnauthorized())
                .andExpect(jsonPath("$.code").value("UNAUTHORIZED"));
        mockMvc.perform(delete("/api/users/me/identities/google"))
                .andExpect(status().isUnauthorized());

        verifyNoInteractions(userIdentityService);
    }

    @Test
    void 로그인한_사용자는_연결_티켓을_받고_연결을_해제할_수_있다() throws Exception {
        AuthUser principal = new AuthUser(5L, "listener");
        when(userIdentityService.issueLinkTicket(5L)).thenReturn("link-raw");

        mockMvc.perform(post("/api/users/me/identities/link-ticket")
                        .with(authentication(new UsernamePasswordAuthenticationToken(principal, null, List.of()))))
                .andExpect(status().isNoContent())
                .andExpect(header().string(HttpHeaders.SET_COOKIE, containsString(SocialCookies.INTENT_COOKIE + "=link-raw")));
        mockMvc.perform(delete("/api/users/me/identities/google")
                        .with(authentication(new UsernamePasswordAuthenticationToken(principal, null, List.of()))))
                .andExpect(status().isNoContent());

        verify(userIdentityService).unlink(5L, "google");
    }

    @Test
    void 소셜_재인증_티켓은_로그인한_사용자만_쿠키로_받는다() throws Exception {
        mockMvc.perform(post("/api/users/me/reauth"))
                .andExpect(status().isUnauthorized())
                .andExpect(jsonPath("$.code").value("UNAUTHORIZED"));
        verifyNoInteractions(userIdentityService);

        AuthUser principal = new AuthUser(5L, "listener");
        when(userIdentityService.issueReauthTicket(5L)).thenReturn("reauth-raw");
        mockMvc.perform(post("/api/users/me/reauth")
                        .with(authentication(new UsernamePasswordAuthenticationToken(principal, null, List.of()))))
                .andExpect(status().isNoContent())
                .andExpect(content().string(""))
                .andExpect(header().string(HttpHeaders.SET_COOKIE,
                        containsString(SocialCookies.INTENT_COOKIE + "=reauth-raw")));
    }

    @Test
    void 마지막_로그인_수단_해제는_409로_응답한다() throws Exception {
        AuthUser principal = new AuthUser(5L, "listener");
        doThrow(new BusinessException(ErrorCode.CONFLICT, "비밀번호를 먼저 설정해 주세요."))
                .when(userIdentityService).unlink(5L, "google");

        mockMvc.perform(delete("/api/users/me/identities/google")
                        .with(authentication(new UsernamePasswordAuthenticationToken(principal, null, List.of()))))
                .andExpect(status().isConflict())
                .andExpect(jsonPath("$.code").value("CONFLICT"));
    }

    @Test
    void 모든_기기에서_로그아웃은_로그인이_필요하다() throws Exception {
        mockMvc.perform(post("/api/users/me/sessions/revoke-all"))
                .andExpect(status().isUnauthorized())
                .andExpect(jsonPath("$.code").value("UNAUTHORIZED"));

        verifyNoInteractions(authService);
    }

    @Test
    void 로그인한_사용자는_모든_기기에서_로그아웃하고_쿠키가_지워진다() throws Exception {
        AuthUser principal = new AuthUser(5L, "listener");

        mockMvc.perform(post("/api/users/me/sessions/revoke-all")
                        .with(authentication(new UsernamePasswordAuthenticationToken(principal, null, List.of()))))
                .andExpect(status().isNoContent())
                .andExpect(header().string(HttpHeaders.SET_COOKIE, containsString("Max-Age=0")));

        verify(authService).revokeAllSessions(5L);
    }

    @Test
    void 비밀번호_변경_요청에도_비밀번호_규칙이_적용된다() throws Exception {
        AuthUser principal = new AuthUser(5L, "listener");

        mockMvc.perform(put("/api/users/me")
                        .with(authentication(new UsernamePasswordAuthenticationToken(principal, null, List.of())))
                        .contentType("application/json")
                        .content("{\"currentPassword\":\"old-password-1\",\"password\":\"short\"}"))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.code").value("BAD_REQUEST"));

        verify(userService, never()).updateUserInfo(any(), any());
    }

    @Test
    void 관리자_API는_로그인이_필요하다() throws Exception {
        mockMvc.perform(get("/api/admin/summary"))
                .andExpect(status().isUnauthorized())
                .andExpect(jsonPath("$.code").value("UNAUTHORIZED"));
        mockMvc.perform(get("/api/admin/reports")).andExpect(status().isUnauthorized());
        mockMvc.perform(post("/api/admin/reports/actions")
                        .contentType("application/json")
                        .content(ADMIN_ACTION_BODY))
                .andExpect(status().isUnauthorized());
        mockMvc.perform(post("/api/admin/content/hide")
                        .contentType("application/json")
                        .content(ADMIN_HIDE_BODY))
                .andExpect(status().isUnauthorized());
        mockMvc.perform(post("/api/admin/users/3/suspension")
                        .contentType("application/json")
                        .content(SUSPENSION_BODY))
                .andExpect(status().isUnauthorized());
        mockMvc.perform(delete("/api/admin/users/3/suspension")).andExpect(status().isUnauthorized());
        for (String path : ADMIN_STATS_PATHS) {
            mockMvc.perform(get(path)).andExpect(status().isUnauthorized());
        }
        for (String path : ADMIN_MEMBER_PATHS) {
            mockMvc.perform(get(path)).andExpect(status().isUnauthorized());
        }
        mockMvc.perform(post(SESSION_REVOKE_PATH)).andExpect(status().isUnauthorized());
        mockMvc.perform(post(AVATAR_REMOVE_PATH).contentType("application/json").content(AVATAR_REMOVE_BODY))
                .andExpect(status().isUnauthorized());

        verifyNoInteractions(adminReportService, userSuspensionService, adminStatsService, adminUserService,
                adminAuditService);
    }

    @Test
    void 일반_사용자는_관리자_API에서_403이다() throws Exception {
        UsernamePasswordAuthenticationToken user = roleAuthentication(new AuthUser(5L, "listener", UserRole.USER));

        mockMvc.perform(get("/api/admin/summary").with(authentication(user)))
                .andExpect(status().isForbidden())
                .andExpect(jsonPath("$.code").value("FORBIDDEN"));
        mockMvc.perform(get("/api/admin/reports").with(authentication(user))).andExpect(status().isForbidden());
        mockMvc.perform(post("/api/admin/reports/actions").with(authentication(user))
                        .contentType("application/json")
                        .content(ADMIN_ACTION_BODY))
                .andExpect(status().isForbidden());
        mockMvc.perform(post("/api/admin/content/hide").with(authentication(user))
                        .contentType("application/json")
                        .content(ADMIN_HIDE_BODY))
                .andExpect(status().isForbidden());
        verify(adminReportService, never()).hideContent(any(), any());
        mockMvc.perform(post("/api/admin/users/3/suspension").with(authentication(user))
                        .contentType("application/json")
                        .content(SUSPENSION_BODY))
                .andExpect(status().isForbidden());
        mockMvc.perform(delete("/api/admin/users/3/suspension").with(authentication(user)))
                .andExpect(status().isForbidden());
        for (String path : ADMIN_STATS_PATHS) {
            mockMvc.perform(get(path).with(authentication(user))).andExpect(status().isForbidden());
        }
        for (String path : ADMIN_MEMBER_PATHS) {
            mockMvc.perform(get(path).with(authentication(user))).andExpect(status().isForbidden());
        }
        mockMvc.perform(post(SESSION_REVOKE_PATH).with(authentication(user))).andExpect(status().isForbidden());
        mockMvc.perform(post(AVATAR_REMOVE_PATH).with(authentication(user))
                        .contentType("application/json").content(AVATAR_REMOVE_BODY))
                .andExpect(status().isForbidden());

        verifyNoInteractions(adminReportService, userSuspensionService, adminStatsService, adminUserService,
                adminAuditService);
    }

    @Test
    void 관리자는_관리자_API의_서비스까지_도달한다() throws Exception {
        UsernamePasswordAuthenticationToken admin = roleAuthentication(new AuthUser(9L, "admin", UserRole.ADMIN));
        when(adminReportService.summary(9L)).thenReturn(new AdminSummaryResponseDto(3));

        mockMvc.perform(get("/api/admin/summary").with(authentication(admin)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.pendingTargets").value(3));
        mockMvc.perform(get("/api/admin/reports").with(authentication(admin))).andExpect(status().isOk());
        mockMvc.perform(get("/api/admin/reports?status=HANDLED&page=2&size=10").with(authentication(admin)))
                .andExpect(status().isOk());
        mockMvc.perform(post("/api/admin/reports/actions").with(authentication(admin))
                        .contentType("application/json")
                        .content(ADMIN_ACTION_BODY))
                .andExpect(status().isOk());
        mockMvc.perform(post("/api/admin/content/hide").with(authentication(admin))
                        .contentType("application/json")
                        .content(ADMIN_HIDE_BODY))
                .andExpect(status().isNoContent());
        mockMvc.perform(post("/api/admin/users/3/suspension").with(authentication(admin))
                        .contentType("application/json")
                        .content(SUSPENSION_BODY))
                .andExpect(status().isOk());
        mockMvc.perform(delete("/api/admin/users/3/suspension").with(authentication(admin)))
                .andExpect(status().isNoContent());

        verify(adminReportService).list(9L, AdminReportQueue.RECEIVED, 0, 20);
        verify(adminReportService).list(9L, AdminReportQueue.HANDLED, 2, 10);
        verify(adminReportService).act(eq(9L), any());
        verify(adminReportService).hideContent(eq(9L), any());
        verify(userSuspensionService).suspend(eq(9L), eq(3L), any());
        verify(userSuspensionService).lift(9L, 3L);
    }

    @Test
    void 관리자는_통계_API의_서비스까지_도달하고_응답은_저장되지_않는다() throws Exception {
        UsernamePasswordAuthenticationToken admin = roleAuthentication(new AuthUser(9L, "admin", UserRole.ADMIN));

        for (String path : ADMIN_STATS_PATHS) {
            mockMvc.perform(get(path).with(authentication(admin)))
                    .andExpect(status().isOk())
                    .andExpect(header().string("Cache-Control", containsString("no-store")));
        }
        mockMvc.perform(get("/api/admin/stats/trends?range=90").with(authentication(admin)))
                .andExpect(status().isOk());

        verify(adminStatsService).overview(9L, 30);
        verify(adminStatsService).trends(9L, 30);
        verify(adminStatsService).trends(9L, 90);
        verify(adminStatsService).engagement(9L, 30);
        verify(adminStatsService).retention(9L, 8);
        verify(adminStatsService).activityHours(9L, 30);
        verify(adminStatsService).reports(9L, 30);
        verify(adminStatsService).dig(9L, 30);
        verify(adminStatsService).content(9L, 30);
        verify(adminStatsService).catalog(9L, 30);
        verify(adminStatsService).audit(9L, 30);
    }

    @Test
    void 관리자는_회원과_관리_기록_API의_서비스까지_도달하고_응답은_저장되지_않는다() throws Exception {
        UsernamePasswordAuthenticationToken admin = roleAuthentication(new AuthUser(9L, "admin", UserRole.ADMIN));

        for (String path : ADMIN_MEMBER_PATHS) {
            mockMvc.perform(get(path).with(authentication(admin)))
                    .andExpect(status().isOk())
                    .andExpect(header().string("Cache-Control", containsString("no-store")));
        }
        mockMvc.perform(get("/api/admin/users?status=SUSPENDED&sort=REPORTS&page=1&size=10")
                        .param("q", "#42")
                        .with(authentication(admin)))
                .andExpect(status().isOk());
        mockMvc.perform(get("/api/admin/audit-logs?action=USER_SUSPEND&adminId=9&subject=3&before=100&size=5")
                        .with(authentication(admin)))
                .andExpect(status().isOk());
        // 본문 없이도, 메모와 함께도 로그아웃 가능
        mockMvc.perform(post(SESSION_REVOKE_PATH).with(authentication(admin))).andExpect(status().isNoContent());
        mockMvc.perform(post(SESSION_REVOKE_PATH).with(authentication(admin))
                        .contentType("application/json")
                        .content("{\"note\":\"계정 문의\"}"))
                .andExpect(status().isNoContent());

        verify(adminUserService).list(9L, null, AdminUserFilter.ALL, AdminUserSort.RECENT, 0, 20);
        verify(adminUserService).list(9L, "#42", AdminUserFilter.SUSPENDED, AdminUserSort.REPORTS, 1, 10);
        verify(adminUserService).detail(9L, 3L);
        verify(adminAuditService).page(9L, null, null, null, null, 30);
        verify(adminAuditService).page(9L, AdminAuditAction.USER_SUSPEND, 9L, 3L, 100L, 5);
        verify(adminUserService).revokeSessions(9L, 3L, null);
        verify(adminUserService).revokeSessions(9L, 3L, "계정 문의");
    }

    @Test
    void 공지는_비로그인도_조회하고_올리기와_내리기는_관리자만_서비스까지_도달한다() throws Exception {
        UsernamePasswordAuthenticationToken member = roleAuthentication(new AuthUser(3L, "tester", UserRole.USER));
        UsernamePasswordAuthenticationToken admin = roleAuthentication(new AuthUser(9L, "admin", UserRole.ADMIN));

        mockMvc.perform(get("/api/board/notices")).andExpect(status().isOk());
        verify(postService).getNotices();

        mockMvc.perform(put(NOTICE_PATH)).andExpect(status().isUnauthorized());
        mockMvc.perform(delete(NOTICE_PATH)).andExpect(status().isUnauthorized());
        mockMvc.perform(put(NOTICE_PATH).with(authentication(member))).andExpect(status().isForbidden());
        mockMvc.perform(delete(NOTICE_PATH).with(authentication(member))).andExpect(status().isForbidden());
        verifyNoMoreInteractions(postService);

        mockMvc.perform(put(NOTICE_PATH).with(authentication(admin))).andExpect(status().isNoContent());
        mockMvc.perform(delete(NOTICE_PATH).with(authentication(admin))).andExpect(status().isNoContent());
        verify(postService).changeNotice(7L, true, 9L);
        verify(postService).changeNotice(7L, false, 9L);
    }

    @Test
    void 관리자는_사유와_함께_회원_사진을_지운다() throws Exception {
        UsernamePasswordAuthenticationToken admin = roleAuthentication(new AuthUser(9L, "admin", UserRole.ADMIN));

        mockMvc.perform(post(AVATAR_REMOVE_PATH).with(authentication(admin))
                        .contentType("application/json").content(AVATAR_REMOVE_BODY))
                .andExpect(status().isNoContent());
        mockMvc.perform(post(AVATAR_REMOVE_PATH).with(authentication(admin))
                        .contentType("application/json").content("{\"reason\":\" \"}"))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.message").value("삭제 사유를 입력해주세요."));

        verify(adminUserService).removeAvatar(9L, 3L, "부적절한 사진");
    }

    @Test
    void 관리자_회원_요청은_조건값과_로그아웃_메모를_검증한다() throws Exception {
        UsernamePasswordAuthenticationToken admin = roleAuthentication(new AuthUser(9L, "admin", UserRole.ADMIN));

        mockMvc.perform(get("/api/admin/users?status=BANNED").with(authentication(admin)))
                .andExpect(status().isBadRequest());
        mockMvc.perform(get("/api/admin/users?sort=NAME").with(authentication(admin)))
                .andExpect(status().isBadRequest());
        mockMvc.perform(get("/api/admin/audit-logs?action=USER_DELETE").with(authentication(admin)))
                .andExpect(status().isBadRequest());
        mockMvc.perform(post(SESSION_REVOKE_PATH).with(authentication(admin))
                        .contentType("application/json")
                        .content("{\"note\":\"" + "가".repeat(501) + "\"}"))
                .andExpect(status().isBadRequest());

        verifyNoInteractions(adminUserService, adminAuditService);
    }

    @Test
    void 관리자_요청은_목록_상태값과_처리_본문과_정지_사유를_검증한다() throws Exception {
        UsernamePasswordAuthenticationToken admin = roleAuthentication(new AuthUser(9L, "admin", UserRole.ADMIN));

        mockMvc.perform(get("/api/admin/reports?status=UNKNOWN").with(authentication(admin)))
                .andExpect(status().isBadRequest());
        mockMvc.perform(post("/api/admin/reports/actions").with(authentication(admin))
                        .contentType("application/json")
                        .content("{\"targetType\":\"REVIEW\",\"targetId\":1}"))
                .andExpect(status().isBadRequest());
        mockMvc.perform(post("/api/admin/reports/actions").with(authentication(admin))
                        .contentType("application/json")
                        .content("{\"targetType\":\"REVIEW\",\"targetId\":1,\"action\":\"HIDE\","
                                + "\"suspend\":{\"days\":7,\"reason\":\" \"}}"))
                .andExpect(status().isBadRequest());
        for (String body : List.of("{\"targetId\":1}", "{\"targetType\":\"POST\"}",
                "{\"targetType\":\"POST\",\"targetId\":1,\"note\":\"" + "가".repeat(501) + "\"}")) {
            mockMvc.perform(post("/api/admin/content/hide").with(authentication(admin))
                            .contentType("application/json")
                            .content(body))
                    .andExpect(status().isBadRequest());
        }
        mockMvc.perform(post("/api/admin/users/3/suspension").with(authentication(admin))
                        .contentType("application/json")
                        .content("{\"days\":7}"))
                .andExpect(status().isBadRequest());

        verifyNoInteractions(adminReportService, userSuspensionService);
    }

    @Test
    void 리스트_배너_업로드와_삭제는_인증이_필요하다() throws Exception {
        MockMultipartFile file = new MockMultipartFile("file", "banner.jpg", "image/jpeg", new byte[]{1, 2, 3});

        mockMvc.perform(multipart(HttpMethod.PUT, "/api/lists/7/banner").file(file))
                .andExpect(status().isUnauthorized());
        mockMvc.perform(delete("/api/lists/7/banner"))
                .andExpect(status().isUnauthorized());
        verifyNoInteractions(listBannerService);

        UsernamePasswordAuthenticationToken member = roleAuthentication(new AuthUser(3L, "tester", UserRole.USER));
        when(listBannerService.upload(eq(7L), eq(3L), any(byte[].class))).thenReturn("banners/7/token.jpg");

        mockMvc.perform(multipart(HttpMethod.PUT, "/api/lists/7/banner").file(file).with(authentication(member)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.bannerPath").value("banners/7/token.jpg"));
        mockMvc.perform(delete("/api/lists/7/banner").with(authentication(member)))
                .andExpect(status().isNoContent());

        verify(listBannerService).remove(7L, 3L);
    }

    private static final List<String> ADMIN_STATS_PATHS = List.of(
            "/api/admin/stats/overview", "/api/admin/stats/trends",
            "/api/admin/stats/engagement", "/api/admin/stats/retention", "/api/admin/stats/activity-hours",
            "/api/admin/stats/reports", "/api/admin/stats/dig", "/api/admin/stats/content",
            "/api/admin/stats/catalog", "/api/admin/stats/audit");
    private static final List<String> ADMIN_MEMBER_PATHS = List.of(
            "/api/admin/users", "/api/admin/users/3", "/api/admin/audit-logs");
    private static final String SESSION_REVOKE_PATH = "/api/admin/users/3/sessions/revoke";
    private static final String NOTICE_PATH = "/api/admin/posts/7/notice";
    private static final String AVATAR_REMOVE_PATH = "/api/admin/users/3/avatar/remove";
    private static final String AVATAR_REMOVE_BODY = "{\"reason\":\"부적절한 사진\"}";

    private static final String ADMIN_ACTION_BODY =
            "{\"targetType\":\"REVIEW\",\"targetId\":1,\"action\":\"DISMISS\",\"note\":null,\"suspend\":null}";
    private static final String ADMIN_HIDE_BODY = "{\"targetType\":\"POST_COMMENT\",\"targetId\":1,\"note\":null}";
    private static final String SUSPENSION_BODY = "{\"days\":7,\"reason\":\"욕설 반복\"}";

    // 실제 필터와 같은 ROLE_ 권한을 담은 인증
    private static UsernamePasswordAuthenticationToken roleAuthentication(AuthUser principal) {
        return new UsernamePasswordAuthenticationToken(principal, null,
                List.of(new SimpleGrantedAuthority("ROLE_" + principal.role().name())));
    }
}
