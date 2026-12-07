package io.github.haengguk.wavespace.oauth;

// 로그인 화면의 oauthError 쿼리 값
public enum SocialLoginFailure {
    CANCELLED("cancelled"),
    FAILED("failed"),
    SUSPENDED("suspended");

    private final String code;

    SocialLoginFailure(String code) {
        this.code = code;
    }

    public String code() {
        return code;
    }
}
