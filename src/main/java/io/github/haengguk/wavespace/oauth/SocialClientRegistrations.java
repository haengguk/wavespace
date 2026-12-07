package io.github.haengguk.wavespace.oauth;

import io.github.haengguk.wavespace.models.SocialProvider;
import org.springframework.security.config.oauth2.client.CommonOAuth2Provider;
import org.springframework.security.oauth2.client.registration.ClientRegistration;
import org.springframework.security.oauth2.client.registration.InMemoryClientRegistrationRepository;
import org.springframework.security.oauth2.core.AuthorizationGrantType;
import org.springframework.security.oauth2.core.ClientAuthenticationMethod;
import org.springframework.util.StringUtils;

import java.util.ArrayList;
import java.util.List;

// 설정에 키가 채워진 제공자만 등록. 콜백 주소는 요청에서 유추하지 않고 설정한 기준 주소로 고정
public final class SocialClientRegistrations {

    public static final String START_BASE_PATH = "/api/auth/oauth2/authorization";
    public static final String CALLBACK_BASE_PATH = "/api/auth/oauth2/callback";

    private static final String NAVER_AUTHORIZATION_URI = "https://nid.naver.com/oauth2.0/authorize";
    private static final String NAVER_TOKEN_URI = "https://nid.naver.com/oauth2.0/token";
    private static final String NAVER_USER_INFO_URI = "https://openapi.naver.com/v1/nid/me";
    private static final String KAKAO_AUTHORIZATION_URI = "https://kauth.kakao.com/oauth/authorize";
    private static final String KAKAO_TOKEN_URI = "https://kauth.kakao.com/oauth/token";
    private static final String KAKAO_USER_INFO_URI = "https://kapi.kakao.com/v2/user/me";

    private SocialClientRegistrations() {
    }

    public static InMemoryClientRegistrationRepository repository(SocialLoginProperties properties) {
        if (!StringUtils.hasText(properties.redirectBaseUrl())) {
            throw new IllegalStateException(
                    "소셜 로그인 키가 설정되어 있으면 app.oauth.redirect-base-url(APP_OAUTH_REDIRECT_BASE_URL)도 지정해야 합니다.");
        }
        String baseUrl = properties.redirectBaseUrl().trim().replaceAll("/+$", "");
        List<ClientRegistration> registrations = new ArrayList<>();
        for (SocialProvider provider : properties.enabledProviders()) {
            SocialLoginProperties.Credentials credentials = properties.credentialsOf(provider);
            String redirectUri = baseUrl + CALLBACK_BASE_PATH + "/" + provider.registrationId();
            registrations.add(switch (provider) {
                case GOOGLE -> google(credentials, redirectUri);
                case NAVER -> naver(credentials, redirectUri);
                case KAKAO -> kakao(credentials, redirectUri);
            });
        }
        return new InMemoryClientRegistrationRepository(registrations);
    }

    private static ClientRegistration google(SocialLoginProperties.Credentials credentials, String redirectUri) {
        return CommonOAuth2Provider.GOOGLE.getBuilder(SocialProvider.GOOGLE.registrationId())
                .clientId(credentials.clientId())
                .clientSecret(credentials.clientSecret())
                .redirectUri(redirectUri)
                .scope("openid", "email", "profile")
                .build();
    }

    // 네이버는 OIDC가 아니라 사용자 정보 API의 response 객체 아래에 고유 식별자(id)와 이메일을 줌
    private static ClientRegistration naver(SocialLoginProperties.Credentials credentials, String redirectUri) {
        return ClientRegistration.withRegistrationId(SocialProvider.NAVER.registrationId())
                .clientName("Naver")
                .clientId(credentials.clientId())
                .clientSecret(credentials.clientSecret())
                .clientAuthenticationMethod(ClientAuthenticationMethod.CLIENT_SECRET_POST)
                .authorizationGrantType(AuthorizationGrantType.AUTHORIZATION_CODE)
                .redirectUri(redirectUri)
                .authorizationUri(NAVER_AUTHORIZATION_URI)
                .tokenUri(NAVER_TOKEN_URI)
                .userInfoUri(NAVER_USER_INFO_URI)
                .userNameAttributeName("response")
                .build();
    }

    // 동의 항목은 카카오 콘솔 설정을 따름. scope를 보내면 콘솔에 없는 항목 요청으로 거절될 수 있어 비워 둠
    private static ClientRegistration kakao(SocialLoginProperties.Credentials credentials, String redirectUri) {
        return ClientRegistration.withRegistrationId(SocialProvider.KAKAO.registrationId())
                .clientName("Kakao")
                .clientId(credentials.clientId())
                .clientSecret(credentials.clientSecret())
                .clientAuthenticationMethod(ClientAuthenticationMethod.CLIENT_SECRET_POST)
                .authorizationGrantType(AuthorizationGrantType.AUTHORIZATION_CODE)
                .redirectUri(redirectUri)
                .authorizationUri(KAKAO_AUTHORIZATION_URI)
                .tokenUri(KAKAO_TOKEN_URI)
                .userInfoUri(KAKAO_USER_INFO_URI)
                .userNameAttributeName("id")
                .build();
    }
}
