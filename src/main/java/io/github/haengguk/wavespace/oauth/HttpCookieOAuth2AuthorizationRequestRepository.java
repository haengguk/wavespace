package io.github.haengguk.wavespace.oauth;

import io.github.haengguk.wavespace.security.SignedTokenCodec;
import io.jsonwebtoken.Claims;
import jakarta.servlet.http.Cookie;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import org.springframework.http.HttpHeaders;
import org.springframework.security.oauth2.client.web.AuthorizationRequestRepository;
import org.springframework.security.oauth2.core.endpoint.OAuth2AuthorizationRequest;

import java.util.LinkedHashMap;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.Set;

// STATELESS를 유지하려고 HTTP 세션 대신 서명한 쿠키(5분)에 인가 요청을 보관.
// 쿠키가 state와 nonce를 브라우저에 묶어 주므로 다른 브라우저로 콜백을 가로채는 로그인 CSRF도 막음
public class HttpCookieOAuth2AuthorizationRequestRepository
        implements AuthorizationRequestRepository<OAuth2AuthorizationRequest> {

    static final String PURPOSE = "oauth-authorization-request";
    // 콜백 처리기가 꺼낸 인가 요청을 읽을 수 있도록 제거 시점에 요청 속성으로 남김
    public static final String LOADED_REQUEST_ATTRIBUTE =
            HttpCookieOAuth2AuthorizationRequestRepository.class.getName() + ".LOADED";

    private final SignedTokenCodec codec;
    private final SocialCookies cookies;

    public HttpCookieOAuth2AuthorizationRequestRepository(SignedTokenCodec codec, SocialCookies cookies) {
        this.codec = codec;
        this.cookies = cookies;
    }

    @Override
    public OAuth2AuthorizationRequest loadAuthorizationRequest(HttpServletRequest request) {
        return readCookie(request)
                .flatMap(token -> codec.decode(PURPOSE, token))
                .map(HttpCookieOAuth2AuthorizationRequestRepository::toRequest)
                .orElse(null);
    }

    @Override
    public void saveAuthorizationRequest(OAuth2AuthorizationRequest authorizationRequest, HttpServletRequest request,
            HttpServletResponse response) {
        if (authorizationRequest == null) {
            response.addHeader(HttpHeaders.SET_COOKIE, cookies.clearAuthorizationRequest().toString());
            return;
        }
        String token = codec.encode(PURPOSE, toClaims(authorizationRequest), SocialCookies.AUTHORIZATION_REQUEST_TTL);
        response.addHeader(HttpHeaders.SET_COOKIE, cookies.issueAuthorizationRequest(token).toString());
    }

    // 콜백은 한 번만 처리되도록 읽으면서 쿠키도 함께 지움
    @Override
    public OAuth2AuthorizationRequest removeAuthorizationRequest(HttpServletRequest request,
            HttpServletResponse response) {
        OAuth2AuthorizationRequest loaded = loadAuthorizationRequest(request);
        response.addHeader(HttpHeaders.SET_COOKIE, cookies.clearAuthorizationRequest().toString());
        if (loaded != null) {
            request.setAttribute(LOADED_REQUEST_ATTRIBUTE, loaded);
        }
        return loaded;
    }

    private Optional<String> readCookie(HttpServletRequest request) {
        Cookie[] all = request.getCookies();
        if (all == null) {
            return Optional.empty();
        }
        for (Cookie cookie : all) {
            if (SocialCookies.AUTHORIZATION_REQUEST_COOKIE.equals(cookie.getName())) {
                return Optional.ofNullable(cookie.getValue());
            }
        }
        return Optional.empty();
    }

    private static Map<String, Object> toClaims(OAuth2AuthorizationRequest authorizationRequest) {
        Map<String, Object> claims = new LinkedHashMap<>();
        claims.put("au", authorizationRequest.getAuthorizationUri());
        claims.put("ci", authorizationRequest.getClientId());
        claims.put("ru", authorizationRequest.getRedirectUri());
        claims.put("sc", List.copyOf(authorizationRequest.getScopes()));
        claims.put("st", authorizationRequest.getState());
        claims.put("ap", stringValues(authorizationRequest.getAdditionalParameters()));
        // registration_id, nonce, PKCE verifier와 이 서비스의 돌아갈 경로·연결 대상 모두 문자열
        claims.put("at", stringValues(authorizationRequest.getAttributes()));
        return claims;
    }

    private static Map<String, String> stringValues(Map<String, Object> source) {
        Map<String, String> result = new LinkedHashMap<>();
        source.forEach((key, value) -> {
            if (value instanceof String text) {
                result.put(key, text);
            }
        });
        return result;
    }

    @SuppressWarnings("unchecked")
    private static OAuth2AuthorizationRequest toRequest(Claims claims) {
        Set<String> scopes = new LinkedHashSet<>((List<String>) claims.get("sc", List.class));
        Map<String, Object> additionalParameters = new LinkedHashMap<>((Map<String, String>) claims.get("ap", Map.class));
        Map<String, Object> attributes = new LinkedHashMap<>((Map<String, String>) claims.get("at", Map.class));
        return OAuth2AuthorizationRequest.authorizationCode()
                .authorizationUri(claims.get("au", String.class))
                .clientId(claims.get("ci", String.class))
                .redirectUri(claims.get("ru", String.class))
                .scopes(scopes)
                .state(claims.get("st", String.class))
                .additionalParameters(additionalParameters)
                .attributes(attributes)
                .build();
    }
}
