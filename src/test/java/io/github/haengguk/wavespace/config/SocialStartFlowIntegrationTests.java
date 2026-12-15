package io.github.haengguk.wavespace.config;

import io.github.haengguk.wavespace.oauth.SocialCookies;
import io.github.haengguk.wavespace.services.SocialIntentStore;
import io.github.haengguk.wavespace.support.PostgreSqlIntegrationTest;
import jakarta.servlet.http.Cookie;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.HttpHeaders;
import org.springframework.test.context.TestPropertySource;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.MvcResult;
import org.springframework.test.web.servlet.ResultActions;
import org.springframework.web.util.UriComponentsBuilder;

import java.util.List;
import java.util.Map;

import static io.github.haengguk.wavespace.support.AuthTestClient.IP_HEADER;
import static io.github.haengguk.wavespace.support.AuthTestClient.uniqueIp;
import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

// 제공자 키가 설정된 상태에서 시작 요청이 만드는 인가 요청 주소, 쿠키, 거절 경로를 확인.
// 제공자 서버와의 통신(토큰 교환)은 포함하지 않음
@PostgreSqlIntegrationTest
@TestPropertySource(properties = {
        "app.oauth.redirect-base-url=http://localhost:5173",
        "app.oauth.google.client-id=test-google-client",
        "app.oauth.google.client-secret=test-google-secret",
        "app.oauth.naver.client-id=test-naver-client",
        "app.oauth.naver.client-secret=test-naver-secret",
        "app.oauth.kakao.client-id=test-kakao-client",
        "app.oauth.kakao.client-secret=test-kakao-secret"
})
class SocialStartFlowIntegrationTests {

    private static final String START = "/api/auth/oauth2/authorization/";
    private static final String CALLBACK = "/api/auth/oauth2/callback/";

    @Autowired
    private MockMvc mockMvc;
    @Autowired
    private SocialIntentStore socialIntentStore;
    @Value("${app.frontend-base-url}")
    private String frontendBaseUrl;

    @Test
    void 키가_설정된_제공자만_목록에_나온다() throws Exception {
        mockMvc.perform(get("/api/auth/providers"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$[0]").value("google"))
                .andExpect(jsonPath("$[1]").value("naver"))
                .andExpect(jsonPath("$[2]").value("kakao"));
    }

    @Test
    void 구글_시작은_구글_동의_화면으로_이동하고_인가_요청을_서명한_쿠키에_담는다() throws Exception {
        MvcResult result = start("google", "redirect=/songs/1").andExpect(status().isFound()).andReturn();

        var location = UriComponentsBuilder.fromUriString(result.getResponse().getRedirectedUrl()).build();
        assertThat(location.getHost()).isEqualTo("accounts.google.com");
        assertThat(location.getQueryParams().getFirst("client_id")).isEqualTo("test-google-client");
        assertThat(location.getQueryParams().getFirst("redirect_uri"))
                .isEqualTo("http://localhost:5173/api/auth/oauth2/callback/google");
        assertThat(location.getQueryParams().getFirst("state")).isNotBlank();
        assertThat(location.getQueryParams().getFirst("nonce")).isNotBlank();
        assertThat(location.getQueryParams().getFirst("scope")).contains("openid");
        // 내부 속성(돌아갈 경로)은 제공자에게 전달되지 않음
        assertThat(result.getResponse().getRedirectedUrl()).doesNotContain("songs").doesNotContain("wavespace_next");

        String setCookie = authorizationCookieHeader(result);
        assertThat(setCookie).contains("HttpOnly").contains("SameSite=Lax")
                .contains("Path=/api/auth/oauth2").contains("Max-Age=300");
    }

    @Test
    void 네이버_시작은_네이버_인증_주소로_이동한다() throws Exception {
        MvcResult result = start("naver", null).andExpect(status().isFound()).andReturn();

        var location = UriComponentsBuilder.fromUriString(result.getResponse().getRedirectedUrl()).build();
        assertThat(location.getHost()).isEqualTo("nid.naver.com");
        assertThat(location.getQueryParams().getFirst("client_id")).isEqualTo("test-naver-client");
        assertThat(location.getQueryParams().getFirst("redirect_uri"))
                .isEqualTo("http://localhost:5173/api/auth/oauth2/callback/naver");
        assertThat(location.getQueryParams().getFirst("state")).isNotBlank();
        assertThat(authorizationCookieHeader(result)).contains("HttpOnly");
    }

    @Test
    void 카카오_시작은_카카오_인증_주소로_이동하고_scope를_보내지_않는다() throws Exception {
        MvcResult result = start("kakao", "redirect=/songs/1").andExpect(status().isFound()).andReturn();

        var location = UriComponentsBuilder.fromUriString(result.getResponse().getRedirectedUrl()).build();
        assertThat(location.getHost()).isEqualTo("kauth.kakao.com");
        assertThat(location.getPath()).isEqualTo("/oauth/authorize");
        assertThat(location.getQueryParams().getFirst("client_id")).isEqualTo("test-kakao-client");
        assertThat(location.getQueryParams().getFirst("redirect_uri"))
                .isEqualTo("http://localhost:5173/api/auth/oauth2/callback/kakao");
        assertThat(location.getQueryParams().getFirst("response_type")).isEqualTo("code");
        assertThat(location.getQueryParams().getFirst("state")).isNotBlank();
        // 동의 항목은 카카오 콘솔 설정을 따르므로 scope 없음
        assertThat(location.getQueryParams().containsKey("scope")).isFalse();
        assertThat(result.getResponse().getRedirectedUrl()).doesNotContain("songs");
        assertThat(authorizationCookieHeader(result)).contains("HttpOnly");
    }

    @Test
    void 등록되지_않은_제공자는_시작할_수_없다() throws Exception {
        MvcResult result = start("apple", null).andReturn();

        assertThat(result.getResponse().getRedirectedUrl()).isEqualTo(frontendBaseUrl + "/login?oauthError=failed");
        assertThat(result.getResponse().getCookie(SocialCookies.AUTHORIZATION_REQUEST_COOKIE)).isNull();
    }

    @Test
    void 연결_의도_쿠키가_없거나_유효하지_않으면_제공자로_보내지_않고_설정_화면으로_돌려보낸다() throws Exception {
        MvcResult withoutCookie = start("google", "intent=link").andExpect(status().isFound()).andReturn();
        MvcResult forged = startWithIntent("google", "intent=link", "not-a-real-ticket").andReturn();

        for (MvcResult result : new MvcResult[] {withoutCookie, forged}) {
            assertThat(result.getResponse().getRedirectedUrl())
                    .isEqualTo(frontendBaseUrl + "/profile?tab=settings&linkError=invalid");
            assertThat(result.getResponse().getCookie(SocialCookies.AUTHORIZATION_REQUEST_COOKIE)).isNull();
        }
    }

    @Test
    void 연결_티켓은_쿠키로만_받고_시작할_때_한_번만_쓸_수_있다() throws Exception {
        String ticket = socialIntentStore.issue(42L, SocialIntentStore.Purpose.LINK);

        MvcResult first = startWithIntent("google", "intent=link", ticket).andReturn();
        MvcResult second = startWithIntent("google", "intent=link", ticket).andReturn();

        assertThat(first.getResponse().getRedirectedUrl()).startsWith("https://accounts.google.com");
        assertThat(first.getResponse().getRedirectedUrl()).doesNotContain(ticket);
        // 쓴 티켓 쿠키는 바로 지움
        assertThat(first.getResponse().getHeaders(HttpHeaders.SET_COOKIE))
                .anyMatch(value -> value.startsWith(SocialCookies.INTENT_COOKIE + "=") && value.contains("Max-Age=0"));
        assertThat(second.getResponse().getRedirectedUrl()).endsWith("linkError=invalid");
    }

    @Test
    void 주소에_실린_예전_방식의_연결_티켓은_받지_않는다() throws Exception {
        String ticket = socialIntentStore.issue(42L, SocialIntentStore.Purpose.LINK);

        MvcResult legacy = start("google", "link=" + ticket).andReturn();

        assertThat(legacy.getResponse().getRedirectedUrl())
                .isEqualTo(frontendBaseUrl + "/profile?tab=settings&linkError=invalid");
        assertThat(legacy.getResponse().getCookie(SocialCookies.AUTHORIZATION_REQUEST_COOKIE)).isNull();
    }

    @Test
    void 알_수_없는_의도는_티켓이_있어도_거절한다() throws Exception {
        String ticket = socialIntentStore.issue(42L, SocialIntentStore.Purpose.LINK);

        MvcResult unknown = startWithIntent("google", "intent=something", ticket).andReturn();

        assertThat(unknown.getResponse().getRedirectedUrl()).endsWith("linkError=invalid");
    }

    @Test
    void 재인증_시작은_제공자마다_다시_로그인하게_하는_파라미터를_붙인다() throws Exception {
        Map<String, Map<String, String>> expected = Map.of(
                "google", Map.of("max_age", "0"),
                "naver", Map.of("auth_type", "reauthenticate"),
                "kakao", Map.of("prompt", "login"));

        for (var entry : expected.entrySet()) {
            String ticket = socialIntentStore.issue(42L, SocialIntentStore.Purpose.REAUTH);
            MvcResult result = startWithIntent(entry.getKey(), "intent=reauth", ticket)
                    .andExpect(status().isFound()).andReturn();

            var query = UriComponentsBuilder.fromUriString(result.getResponse().getRedirectedUrl()).build()
                    .getQueryParams();
            entry.getValue().forEach((name, value) -> assertThat(query.getFirst(name)).as(entry.getKey()).isEqualTo(value));
            assertThat(result.getResponse().getRedirectedUrl()).doesNotContain(ticket).doesNotContain("wavespace_reauth");
            assertThat(authorizationCookieHeader(result)).contains("HttpOnly");
        }
    }

    @Test
    void 일반_로그인_시작에는_재로그인_파라미터를_붙이지_않는다() throws Exception {
        for (String provider : List.of("google", "naver", "kakao")) {
            var query = UriComponentsBuilder.fromUriString(start(provider, null).andReturn().getResponse()
                    .getRedirectedUrl()).build().getQueryParams();
            assertThat(query.keySet()).as(provider).doesNotContain("max_age", "auth_type", "prompt");
        }
    }

    @Test
    void 재인증_티켓이_없거나_다른_목적이면_설정_화면에_실패를_알린다() throws Exception {
        String linkTicket = socialIntentStore.issue(42L, SocialIntentStore.Purpose.LINK);
        String reauthTicket = socialIntentStore.issue(42L, SocialIntentStore.Purpose.REAUTH);

        MvcResult withoutCookie = start("google", "intent=reauth").andReturn();
        MvcResult wrongPurpose = startWithIntent("google", "intent=reauth", linkTicket).andReturn();
        MvcResult reauthAsLink = startWithIntent("google", "intent=link", reauthTicket).andReturn();

        for (MvcResult result : new MvcResult[] {withoutCookie, wrongPurpose}) {
            assertThat(result.getResponse().getRedirectedUrl())
                    .isEqualTo(frontendBaseUrl + "/profile?tab=settings&reauth=failed");
            assertThat(result.getResponse().getCookie(SocialCookies.AUTHORIZATION_REQUEST_COOKIE)).isNull();
        }
        assertThat(reauthAsLink.getResponse().getRedirectedUrl()).endsWith("linkError=invalid");
    }

    @Test
    void 쿠키가_없거나_변조된_콜백은_실패_화면으로_돌려보낸다() throws Exception {
        MvcResult withoutCookie = mockMvc.perform(get(CALLBACK + "google")
                        .param("code", "abc").param("state", "xyz").header(IP_HEADER, uniqueIp()))
                .andReturn();
        MvcResult tampered = mockMvc.perform(get(CALLBACK + "google")
                        .param("code", "abc").param("state", "xyz").header(IP_HEADER, uniqueIp())
                        .cookie(new Cookie(SocialCookies.AUTHORIZATION_REQUEST_COOKIE, "forged.value.here")))
                .andReturn();

        assertThat(withoutCookie.getResponse().getRedirectedUrl()).isEqualTo(frontendBaseUrl + "/login?oauthError=failed");
        assertThat(tampered.getResponse().getRedirectedUrl()).isEqualTo(frontendBaseUrl + "/login?oauthError=failed");
    }

    @Test
    void 제공자에서_동의를_취소하고_돌아오면_cancelled로_로그인_화면에_돌려보낸다() throws Exception {
        MvcResult started = start("google", null).andReturn();
        String state = UriComponentsBuilder.fromUriString(started.getResponse().getRedirectedUrl()).build()
                .getQueryParams().getFirst("state");
        Cookie cookie = started.getResponse().getCookie(SocialCookies.AUTHORIZATION_REQUEST_COOKIE);

        MvcResult callback = mockMvc.perform(get(CALLBACK + "google")
                        .param("error", "access_denied").param("state", state)
                        .header(IP_HEADER, uniqueIp()).cookie(cookie))
                .andReturn();

        assertThat(callback.getResponse().getRedirectedUrl())
                .isEqualTo(frontendBaseUrl + "/login?oauthError=cancelled");
        // 인가 요청 쿠키는 한 번 쓰고 지움
        assertThat(callback.getResponse().getHeaders(HttpHeaders.SET_COOKIE))
                .anyMatch(value -> value.startsWith(SocialCookies.AUTHORIZATION_REQUEST_COOKIE + "=") && value.contains("Max-Age=0"));
    }

    @Test
    void 상태값이_다른_콜백은_거절한다() throws Exception {
        MvcResult started = start("google", null).andReturn();
        Cookie cookie = started.getResponse().getCookie(SocialCookies.AUTHORIZATION_REQUEST_COOKIE);

        MvcResult callback = mockMvc.perform(get(CALLBACK + "google")
                        .param("code", "abc").param("state", "another-state")
                        .header(IP_HEADER, uniqueIp()).cookie(cookie))
                .andReturn();

        assertThat(callback.getResponse().getRedirectedUrl()).isEqualTo(frontendBaseUrl + "/login?oauthError=failed");
    }

    @Test
    void 같은_IP의_시작_요청이_한도를_넘으면_제공자로_보내지_않고_실패_화면으로_돌려보낸다() throws Exception {
        String ip = uniqueIp();
        for (int i = 0; i < 30; i++) {
            MvcResult ok = startFrom("google", null, ip).andReturn();
            assertThat(ok.getResponse().getRedirectedUrl()).startsWith("https://accounts.google.com");
        }

        MvcResult limited = startFrom("google", null, ip).andReturn();

        assertThat(limited.getResponse().getRedirectedUrl()).isEqualTo(frontendBaseUrl + "/login?oauthError=failed");
        assertThat(limited.getResponse().getCookie(SocialCookies.AUTHORIZATION_REQUEST_COOKIE)).isNull();
    }

    private ResultActions start(String provider, String query) throws Exception {
        return startFrom(provider, query, uniqueIp());
    }

    private ResultActions startFrom(String provider, String query, String ip) throws Exception {
        String uri = START + provider + (query == null ? "" : "?" + query);
        return mockMvc.perform(get(uri).header(IP_HEADER, ip));
    }

    private ResultActions startWithIntent(String provider, String query, String ticket) throws Exception {
        return mockMvc.perform(get(START + provider + "?" + query)
                .header(IP_HEADER, uniqueIp())
                .cookie(new Cookie(SocialCookies.INTENT_COOKIE, ticket)));
    }

    private static String authorizationCookieHeader(MvcResult result) {
        return result.getResponse().getHeaders(HttpHeaders.SET_COOKIE).stream()
                .filter(value -> value.startsWith(SocialCookies.AUTHORIZATION_REQUEST_COOKIE + "="))
                .findFirst()
                .orElseThrow(() -> new AssertionError("인가 요청 쿠키가 없음"));
    }
}
