package io.github.haengguk.wavespace.oauth;

import org.junit.jupiter.api.Test;
import org.springframework.mock.web.MockHttpServletRequest;
import org.springframework.mock.web.MockHttpServletResponse;
import org.springframework.security.authentication.BadCredentialsException;
import org.springframework.security.core.AuthenticationException;
import org.springframework.security.oauth2.core.OAuth2AuthenticationException;
import org.springframework.security.oauth2.core.OAuth2Error;
import org.springframework.security.oauth2.core.OAuth2ErrorCodes;
import org.springframework.security.oauth2.core.endpoint.OAuth2AuthorizationRequest;

import static org.assertj.core.api.Assertions.assertThat;

class SocialLoginFailureHandlerTests {

    private final SocialRedirects redirects = new SocialRedirects("https://app.test/");
    private final SocialLoginFailureHandler handler = new SocialLoginFailureHandler(redirects);

    @Test
    void 동의_화면에서_취소하면_cancelled로_로그인_화면에_돌려보낸다() throws Exception {
        MockHttpServletResponse response = run(new MockHttpServletRequest(),
                new OAuth2AuthenticationException(new OAuth2Error(OAuth2ErrorCodes.ACCESS_DENIED)));

        assertThat(response.getRedirectedUrl()).isEqualTo("https://app.test/login?oauthError=cancelled");
    }

    @Test
    void 그_밖의_오류는_제공자_메시지를_싣지_않고_failed로_돌려보낸다() throws Exception {
        MockHttpServletResponse invalidRequest = run(new MockHttpServletRequest(),
                new OAuth2AuthenticationException(new OAuth2Error(
                        OAuth2ErrorCodes.INVALID_REQUEST, "secret-detail-from-provider", null)));
        MockHttpServletResponse other = run(new MockHttpServletRequest(), new BadCredentialsException("boom"));

        assertThat(invalidRequest.getRedirectedUrl()).isEqualTo("https://app.test/login?oauthError=failed");
        assertThat(other.getRedirectedUrl()).isEqualTo("https://app.test/login?oauthError=failed");
    }

    @Test
    void 연결_흐름의_실패는_설정_화면으로_돌려보낸다() throws Exception {
        MockHttpServletRequest request = new MockHttpServletRequest();
        OAuth2AuthorizationRequest loaded = OAuth2AuthorizationRequest.authorizationCode()
                .authorizationUri("https://accounts.google.com/o/oauth2/v2/auth")
                .clientId("client")
                .attributes(attributes -> attributes.put(SocialAuthorizationRequestResolver.LINK_USER_ATTRIBUTE, "7"))
                .build();
        request.setAttribute(HttpCookieOAuth2AuthorizationRequestRepository.LOADED_REQUEST_ATTRIBUTE, loaded);

        MockHttpServletResponse cancelled = run(request,
                new OAuth2AuthenticationException(new OAuth2Error(OAuth2ErrorCodes.ACCESS_DENIED)));
        MockHttpServletResponse failed = run(request, new BadCredentialsException("boom"));

        assertThat(cancelled.getRedirectedUrl()).isEqualTo("https://app.test/profile?tab=settings&linkError=cancelled");
        assertThat(failed.getRedirectedUrl()).isEqualTo("https://app.test/profile?tab=settings&linkError=failed");
    }

    private MockHttpServletResponse run(MockHttpServletRequest request, AuthenticationException exception)
            throws Exception {
        MockHttpServletResponse response = new MockHttpServletResponse();
        handler.onAuthenticationFailure(request, response, exception);
        return response;
    }
}
