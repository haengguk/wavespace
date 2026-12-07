package io.github.haengguk.wavespace.oauth;

import io.github.haengguk.wavespace.models.SocialProvider;
import io.github.haengguk.wavespace.validation.EmailAddresses;
import org.springframework.security.oauth2.client.authentication.OAuth2AuthenticationToken;
import org.springframework.security.oauth2.core.user.OAuth2User;
import org.springframework.stereotype.Component;

import java.util.Map;

// 구글(OIDC)·네이버·카카오(사용자 정보 API) 응답 모양의 차이를 한곳에서 흡수
@Component
public class SocialProfileExtractor {

    private static final int MAX_PROVIDER_USER_ID_LENGTH = 255;

    public SocialProfile extract(OAuth2AuthenticationToken authentication) {
        SocialProvider provider = SocialProvider.fromRegistrationId(authentication.getAuthorizedClientRegistrationId())
                .orElseThrow(() -> new IllegalArgumentException("지원하지 않는 제공자입니다."));
        OAuth2User principal = authentication.getPrincipal();
        return switch (provider) {
            case GOOGLE -> fromGoogle(principal);
            case NAVER -> fromNaver(principal);
            case KAKAO -> fromKakao(principal);
        };
    }

    // 구글은 ID 토큰의 sub가 계정 고유 식별자이고, email_verified가 true일 때만 인증된 주소로 취급
    private SocialProfile fromGoogle(OAuth2User principal) {
        String id = text(principal.getAttribute("sub"));
        return build(SocialProvider.GOOGLE, id, text(principal.getAttribute("email")),
                isTrue(principal.getAttribute("email_verified")));
    }

    // 네이버는 이메일의 소유 확인 여부를 알려 주지 않으므로 항상 미인증으로 취급
    private SocialProfile fromNaver(OAuth2User principal) {
        Object response = principal.getAttribute("response");
        if (!(response instanceof Map<?, ?> fields)) {
            throw new IllegalArgumentException("네이버 응답에 response가 없습니다.");
        }
        return build(SocialProvider.NAVER, text(fields.get("id")), text(fields.get("email")), false);
    }

    // 카카오는 숫자 id를 주고, 이메일은 kakao_account 아래에 유효·인증 여부와 함께 옴. 이메일 동의를 받지 않았으면 kakao_account에 이메일 없음
    private SocialProfile fromKakao(OAuth2User principal) {
        Object id = principal.getAttribute("id");
        String providerUserId = id instanceof Number || id instanceof String ? String.valueOf(id) : null;
        Object account = principal.getAttribute("kakao_account");
        if (!(account instanceof Map<?, ?> fields)) {
            return build(SocialProvider.KAKAO, providerUserId, null, false);
        }
        boolean verified = isTrue(fields.get("is_email_valid")) && isTrue(fields.get("is_email_verified"));
        return build(SocialProvider.KAKAO, providerUserId, text(fields.get("email")), verified);
    }

    private SocialProfile build(SocialProvider provider, String id, String rawEmail, boolean emailVerified) {
        if (id == null || id.isBlank() || id.length() > MAX_PROVIDER_USER_ID_LENGTH) {
            throw new IllegalArgumentException("제공자 식별자가 올바르지 않습니다.");
        }
        String email = EmailAddresses.normalize(rawEmail);
        boolean usableEmail = email != null && EmailAddresses.isValid(email);
        return new SocialProfile(provider, id, usableEmail ? email : null, emailVerified && usableEmail);
    }

    private static String text(Object value) {
        return value instanceof String string ? string : null;
    }

    // 제공자에 따라 불리언 또는 "true" 문자열로 옴
    private static boolean isTrue(Object value) {
        return Boolean.TRUE.equals(value) || "true".equalsIgnoreCase(value instanceof String s ? s : null);
    }
}
