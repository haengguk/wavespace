package io.github.haengguk.wavespace.oauth;

import jakarta.servlet.http.HttpServletRequest;
import org.springframework.security.oauth2.client.registration.ClientRegistrationRepository;
import org.springframework.security.oauth2.client.web.DefaultOAuth2AuthorizationRequestResolver;
import org.springframework.security.oauth2.client.web.OAuth2AuthorizationRequestResolver;
import org.springframework.security.oauth2.core.endpoint.OAuth2AuthorizationRequest;
import org.springframework.security.oauth2.core.endpoint.OAuth2ParameterNames;

import java.util.Map;

// 인가 요청에 "돌아갈 경로"와 "연결·재인증 대상 사용자"를 얹음. 속성은 제공자에게 전달되지 않고 서명한 쿠키에만 실림.
// 재인증이면 제공자에 남은 로그인 상태로 그냥 지나가지 않도록 다시 로그인하게 하는 파라미터를 붙임
public class SocialAuthorizationRequestResolver implements OAuth2AuthorizationRequestResolver {

    public static final String NEXT_ATTRIBUTE = "wavespace_next";
    public static final String LINK_USER_ATTRIBUTE = "wavespace_link_user";
    public static final String REAUTH_USER_ATTRIBUTE = "wavespace_reauth_user";
    // 시작 필터가 검증한 값을 이 요청 안에서 넘기는 속성 이름
    static final String REQUEST_NEXT = SocialAuthorizationRequestResolver.class.getName() + ".NEXT";
    static final String REQUEST_LINK_USER = SocialAuthorizationRequestResolver.class.getName() + ".LINK_USER";
    static final String REQUEST_REAUTH_USER = SocialAuthorizationRequestResolver.class.getName() + ".REAUTH_USER";

    private final DefaultOAuth2AuthorizationRequestResolver delegate;

    public SocialAuthorizationRequestResolver(ClientRegistrationRepository registrations) {
        this.delegate = new DefaultOAuth2AuthorizationRequestResolver(registrations,
                SocialClientRegistrations.START_BASE_PATH);
    }

    @Override
    public OAuth2AuthorizationRequest resolve(HttpServletRequest request) {
        return decorate(delegate.resolve(request), request);
    }

    @Override
    public OAuth2AuthorizationRequest resolve(HttpServletRequest request, String clientRegistrationId) {
        return decorate(delegate.resolve(request, clientRegistrationId), request);
    }

    private OAuth2AuthorizationRequest decorate(OAuth2AuthorizationRequest authorizationRequest,
            HttpServletRequest request) {
        if (authorizationRequest == null) {
            return null;
        }
        Object next = request.getAttribute(REQUEST_NEXT);
        Object linkUser = request.getAttribute(REQUEST_LINK_USER);
        Object reauthUser = request.getAttribute(REQUEST_REAUTH_USER);
        Object registrationId = authorizationRequest.getAttribute(OAuth2ParameterNames.REGISTRATION_ID);
        // from()은 요청 주소를 복사하지 않고 build()에서 다시 만들어 덧붙인 파라미터가 제공자 주소에 반영
        return OAuth2AuthorizationRequest.from(authorizationRequest)
                .attributes(attributes -> {
                    attributes.put(NEXT_ATTRIBUTE, next instanceof String text ? text : SafeRedirectPath.DEFAULT_PATH);
                    if (linkUser instanceof Long userId) {
                        attributes.put(LINK_USER_ATTRIBUTE, String.valueOf(userId));
                    }
                    if (reauthUser instanceof Long userId) {
                        attributes.put(REAUTH_USER_ATTRIBUTE, String.valueOf(userId));
                    }
                })
                .additionalParameters(parameters -> {
                    if (reauthUser instanceof Long && registrationId instanceof String id) {
                        parameters.putAll(forceLoginParameters(id));
                    }
                })
                .build();
    }

    // 제공자마다 다른 재로그인 요청 방식. 구글은 max_age=0을 보내고 ID 토큰의 auth_time으로 다시 확인
    static Map<String, String> forceLoginParameters(String registrationId) {
        return switch (registrationId) {
            case "kakao" -> Map.of("prompt", "login");
            case "naver" -> Map.of("auth_type", "reauthenticate");
            case "google" -> Map.of("max_age", "0");
            default -> Map.of();
        };
    }
}
