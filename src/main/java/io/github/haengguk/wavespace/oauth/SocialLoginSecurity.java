package io.github.haengguk.wavespace.oauth;

import io.github.haengguk.wavespace.security.AuthCookies;
import io.github.haengguk.wavespace.security.ClientIpResolver;
import io.github.haengguk.wavespace.security.RateLimiter;
import io.github.haengguk.wavespace.security.SignedTokenCodec;
import io.github.haengguk.wavespace.services.SocialIntentStore;
import io.github.haengguk.wavespace.services.SocialAuthService;
import org.springframework.context.annotation.Conditional;
import org.springframework.http.client.SimpleClientHttpRequestFactory;
import org.springframework.security.config.annotation.web.builders.HttpSecurity;
import org.springframework.security.oauth2.client.endpoint.DefaultAuthorizationCodeTokenResponseClient;
import org.springframework.security.oauth2.client.oidc.userinfo.OidcUserService;
import org.springframework.security.oauth2.client.registration.ClientRegistrationRepository;
import org.springframework.security.oauth2.client.userinfo.DefaultOAuth2UserService;
import org.springframework.security.oauth2.client.web.OAuth2AuthorizationRequestRedirectFilter;
import org.springframework.security.oauth2.core.http.converter.OAuth2AccessTokenResponseHttpMessageConverter;
import org.springframework.security.oauth2.client.http.OAuth2ErrorResponseErrorHandler;
import org.springframework.http.converter.FormHttpMessageConverter;
import org.springframework.stereotype.Component;
import org.springframework.web.client.RestTemplate;

import java.util.List;

// 키가 하나라도 채워졌을 때만 만들어지는 소셜 로그인 보안 설정. 없으면 OAuth 경로는 아예 존재하지 않음
@Component
@Conditional(SocialLoginEnabledCondition.class)
public class SocialLoginSecurity {

    // 제공자 응답 지연이 요청 스레드를 오래 붙잡지 않도록 토큰·사용자 정보 호출에 제한
    private static final int CONNECT_TIMEOUT_MILLIS = 5_000;
    private static final int READ_TIMEOUT_MILLIS = 10_000;

    private final ClientRegistrationRepository registrations;
    private final HttpCookieOAuth2AuthorizationRequestRepository authorizationRequests;
    private final SocialStartFilter startFilter;
    private final SocialLoginSuccessHandler successHandler;
    private final SocialLoginFailureHandler failureHandler;

    public SocialLoginSecurity(
            SocialLoginProperties properties,
            SignedTokenCodec codec,
            SocialCookies socialCookies,
            SocialRedirects redirects,
            SocialProfileExtractor profileExtractor,
            SocialAuthService socialAuthService,
            AuthCookies authCookies,
            RateLimiter rateLimiter,
            ClientIpResolver clientIpResolver,
            SocialIntentStore socialIntentStore) {
        this.registrations = SocialClientRegistrations.repository(properties);
        this.authorizationRequests = new HttpCookieOAuth2AuthorizationRequestRepository(codec, socialCookies);
        this.startFilter = new SocialStartFilter(rateLimiter, clientIpResolver, socialIntentStore, socialCookies, redirects,
                registrations);
        this.successHandler = new SocialLoginSuccessHandler(profileExtractor, socialAuthService, authCookies,
                socialCookies, redirects);
        this.failureHandler = new SocialLoginFailureHandler(redirects);
    }

    public void apply(HttpSecurity http) throws Exception {
        http.oauth2Login(oauth -> oauth
                // 기본 로그인 페이지를 만들지 않도록 사용자 지정 경로를 지정. 실제 화면은 프론트엔드가 담당
                .loginPage("/login")
                .clientRegistrationRepository(registrations)
                .authorizedClientRepository(new DiscardingAuthorizedClientRepository())
                .authorizationEndpoint(endpoint -> endpoint
                        .baseUri(SocialClientRegistrations.START_BASE_PATH)
                        .authorizationRequestRepository(authorizationRequests)
                        .authorizationRequestResolver(new SocialAuthorizationRequestResolver(registrations)))
                .redirectionEndpoint(endpoint -> endpoint
                        .baseUri(SocialClientRegistrations.CALLBACK_BASE_PATH + "/*"))
                .tokenEndpoint(endpoint -> endpoint.accessTokenResponseClient(tokenResponseClient()))
                .userInfoEndpoint(endpoint -> endpoint
                        .userService(userService())
                        .oidcUserService(oidcUserService()))
                .successHandler(successHandler)
                .failureHandler(failureHandler));
        http.addFilterBefore(startFilter, OAuth2AuthorizationRequestRedirectFilter.class);
    }

    private static DefaultAuthorizationCodeTokenResponseClient tokenResponseClient() {
        RestTemplate restTemplate = new RestTemplate(
                List.of(new FormHttpMessageConverter(), new OAuth2AccessTokenResponseHttpMessageConverter()));
        restTemplate.setRequestFactory(requestFactory());
        restTemplate.setErrorHandler(new OAuth2ErrorResponseErrorHandler());
        DefaultAuthorizationCodeTokenResponseClient client = new DefaultAuthorizationCodeTokenResponseClient();
        client.setRestOperations(restTemplate);
        return client;
    }

    private static DefaultOAuth2UserService userService() {
        RestTemplate restTemplate = new RestTemplate(requestFactory());
        restTemplate.setErrorHandler(new OAuth2ErrorResponseErrorHandler());
        DefaultOAuth2UserService service = new DefaultOAuth2UserService();
        service.setRestOperations(restTemplate);
        return service;
    }

    private static OidcUserService oidcUserService() {
        OidcUserService service = new OidcUserService();
        service.setOauth2UserService(userService());
        return service;
    }

    private static SimpleClientHttpRequestFactory requestFactory() {
        SimpleClientHttpRequestFactory factory = new SimpleClientHttpRequestFactory();
        factory.setConnectTimeout(CONNECT_TIMEOUT_MILLIS);
        factory.setReadTimeout(READ_TIMEOUT_MILLIS);
        return factory;
    }
}
