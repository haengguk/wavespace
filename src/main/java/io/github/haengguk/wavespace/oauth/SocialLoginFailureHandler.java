package io.github.haengguk.wavespace.oauth;

import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import lombok.extern.slf4j.Slf4j;
import org.springframework.security.core.AuthenticationException;
import org.springframework.security.oauth2.core.OAuth2AuthenticationException;
import org.springframework.security.oauth2.core.OAuth2ErrorCodes;
import org.springframework.security.web.authentication.AuthenticationFailureHandler;

import java.io.IOException;

// 동의 화면 취소와 그 밖의 실패를 구분해 프론트엔드로 돌려보냄. 제공자가 준 오류 설명은 화면에 싣지 않음
@Slf4j
public class SocialLoginFailureHandler implements AuthenticationFailureHandler {

    private final SocialRedirects redirects;

    public SocialLoginFailureHandler(SocialRedirects redirects) {
        this.redirects = redirects;
    }

    @Override
    public void onAuthenticationFailure(HttpServletRequest request, HttpServletResponse response,
            AuthenticationException exception) throws IOException {
        SocialLoginFailure failure = failureOf(exception);
        if (failure == SocialLoginFailure.FAILED) {
            log.warn("소셜 로그인 실패: {}", describe(exception));
        }
        Long linkUserId = SocialLoginSuccessHandler.linkUserOf(request);
        response.sendRedirect(linkUserId != null ? redirects.linkError(failure.code()) : redirects.loginError(failure));
    }

    static SocialLoginFailure failureOf(AuthenticationException exception) {
        if (exception instanceof OAuth2AuthenticationException oauth
                && OAuth2ErrorCodes.ACCESS_DENIED.equals(oauth.getError().getErrorCode())) {
            return SocialLoginFailure.CANCELLED;
        }
        return SocialLoginFailure.FAILED;
    }

    // 오류 코드만 기록. 메시지에는 제공자 응답 일부가 섞일 수 있어 남기지 않음
    private static String describe(AuthenticationException exception) {
        if (exception instanceof OAuth2AuthenticationException oauth) {
            return oauth.getError().getErrorCode();
        }
        return exception.getClass().getSimpleName();
    }
}
