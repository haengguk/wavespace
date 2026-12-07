package io.github.haengguk.wavespace.services;

import io.github.haengguk.wavespace.models.SocialProvider;
import io.github.haengguk.wavespace.oauth.SocialCookies;
import io.github.haengguk.wavespace.oauth.SocialProfile;
import io.github.haengguk.wavespace.security.SignedTokenCodec;
import io.jsonwebtoken.Claims;
import org.springframework.stereotype.Component;

import java.util.LinkedHashMap;
import java.util.Map;
import java.util.Optional;

// 처음 보는 소셜 계정이 아이디를 정하기 전까지 들고 있는 가입 티켓(서명 쿠키 값). 서버에는 아무것도 저장하지 않음
@Component
public class SocialSignupTickets {

    static final String PURPOSE = "social-signup";

    private final SignedTokenCodec codec;

    public SocialSignupTickets(SignedTokenCodec codec) {
        this.codec = codec;
    }

    public String issue(SocialProfile profile, String suggestedUsername) {
        Map<String, Object> claims = new LinkedHashMap<>();
        claims.put("pv", profile.provider().registrationId());
        claims.put("uid", profile.providerUserId());
        if (profile.email() != null) {
            claims.put("em", profile.email());
        }
        claims.put("ev", profile.emailVerified());
        claims.put("un", suggestedUsername);
        return codec.encode(PURPOSE, claims, SocialCookies.SIGNUP_TTL);
    }

    // 서명이 틀렸거나 만료됐거나 내용이 깨졌으면 비어 있음
    public Optional<SignupTicket> read(String token) {
        return codec.decode(PURPOSE, token).flatMap(SocialSignupTickets::toTicket);
    }

    private static Optional<SignupTicket> toTicket(Claims claims) {
        Optional<SocialProvider> provider = SocialProvider.fromRegistrationId(claims.get("pv", String.class));
        String providerUserId = claims.get("uid", String.class);
        if (provider.isEmpty() || providerUserId == null || providerUserId.isBlank()) {
            return Optional.empty();
        }
        String email = claims.get("em", String.class);
        boolean verified = Boolean.TRUE.equals(claims.get("ev", Boolean.class)) && email != null;
        return Optional.of(new SignupTicket(provider.get(), providerUserId, email, verified,
                claims.get("un", String.class)));
    }

    public record SignupTicket(SocialProvider provider, String providerUserId, String email, boolean emailVerified,
            String suggestedUsername) {
    }
}
