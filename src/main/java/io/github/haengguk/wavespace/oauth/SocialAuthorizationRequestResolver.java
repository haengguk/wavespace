package io.github.haengguk.wavespace.oauth;

import jakarta.servlet.http.HttpServletRequest;
import org.springframework.security.oauth2.client.registration.ClientRegistrationRepository;
import org.springframework.security.oauth2.client.web.DefaultOAuth2AuthorizationRequestResolver;
import org.springframework.security.oauth2.client.web.OAuth2AuthorizationRequestResolver;
import org.springframework.security.oauth2.core.endpoint.OAuth2AuthorizationRequest;

// 인가 요청에 "돌아갈 경로"와 "연결 대상 사용자"를 얹음. 속성은 제공자에게 전달되지 않고 서명한 쿠키에만 실림
public class SocialAuthorizationRequestResolver implements OAuth2AuthorizationRequestResolver {

    public static final String NEXT_ATTRIBUTE = "wavespace_next";
    public static final String LINK_USER_ATTRIBUTE = "wavespace_link_user";
    // 시작 필터가 검증한 값을 이 요청 안에서 넘기는 속성 이름
    static final String REQUEST_NEXT = SocialAuthorizationRequestResolver.class.getName() + ".NEXT";
    static final String REQUEST_LINK_USER = SocialAuthorizationRequestResolver.class.getName() + ".LINK_USER";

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
        return OAuth2AuthorizationRequest.from(authorizationRequest)
                .attributes(attributes -> {
                    attributes.put(NEXT_ATTRIBUTE, next instanceof String text ? text : SafeRedirectPath.DEFAULT_PATH);
                    if (linkUser instanceof Long userId) {
                        attributes.put(LINK_USER_ATTRIBUTE, String.valueOf(userId));
                    }
                })
                .build();
    }
}
