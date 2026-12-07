package io.github.haengguk.wavespace.oauth;

// 제공자 인증은 통과했지만 이 서비스가 로그인을 허용하지 않는 경우
public class SocialLoginException extends RuntimeException {

    private final SocialLoginFailure failure;

    public SocialLoginException(SocialLoginFailure failure) {
        super(failure.code());
        this.failure = failure;
    }

    public SocialLoginFailure getFailure() {
        return failure;
    }
}
