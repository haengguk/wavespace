package io.github.haengguk.wavespace.models;

// 처음 가입한 수단. 나중에 소셜 연결이나 비밀번호 설정이 생겨도 바뀌지 않음
public enum SignupMethod {
    PASSWORD,
    GOOGLE,
    NAVER,
    KAKAO;

    public static SignupMethod of(SocialProvider provider) {
        return switch (provider) {
            case GOOGLE -> GOOGLE;
            case NAVER -> NAVER;
            case KAKAO -> KAKAO;
        };
    }
}
