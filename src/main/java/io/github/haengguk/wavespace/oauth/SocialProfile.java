package io.github.haengguk.wavespace.oauth;

import io.github.haengguk.wavespace.models.SocialProvider;

// 제공자 응답에서 이 서비스가 쓰는 값만 추린 것. email은 형식이 맞을 때만 소문자로 정리해 담김
public record SocialProfile(SocialProvider provider, String providerUserId, String email, boolean emailVerified) {

    // 인증 여부는 이메일이 있을 때만 의미가 있음
    public SocialProfile {
        emailVerified = emailVerified && email != null;
    }
}
