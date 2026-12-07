package io.github.haengguk.wavespace.models;

import java.util.Locale;
import java.util.Optional;

public enum SocialProvider {
    GOOGLE,
    NAVER,
    KAKAO;

    // 경로 변수와 ClientRegistration 등록 id에 쓰는 소문자 이름
    public String registrationId() {
        return name().toLowerCase(Locale.ROOT);
    }

    public static Optional<SocialProvider> fromRegistrationId(String registrationId) {
        if (registrationId == null) {
            return Optional.empty();
        }
        for (SocialProvider provider : values()) {
            if (provider.registrationId().equals(registrationId.toLowerCase(Locale.ROOT))) {
                return Optional.of(provider);
            }
        }
        return Optional.empty();
    }
}
