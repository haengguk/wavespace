package io.github.haengguk.wavespace.security;

import io.jsonwebtoken.Claims;
import io.jsonwebtoken.JwtException;
import io.jsonwebtoken.Jwts;
import io.jsonwebtoken.SignatureAlgorithm;
import io.jsonwebtoken.security.Keys;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Component;

import javax.crypto.Mac;
import javax.crypto.spec.SecretKeySpec;
import java.nio.charset.StandardCharsets;
import java.security.GeneralSecurityException;
import java.security.Key;
import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.util.Base64;
import java.util.Date;
import java.util.Map;
import java.util.Optional;

// 세션 없이 짧은 상태를 쿠키에 싣기 위한 HMAC 서명 토큰(OAuth 인가 요청, 소셜 가입 티켓).
// 액세스 토큰과 같은 비밀값에서 용도별 키를 따로 파생하고 audience로 용도를 구분해, 한 용도의 토큰이 다른 곳에 통하지 않음.
@Component
public class SignedTokenCodec {

    private static final String KEY_LABEL = "mmo-signed-token-v1";

    private final Key key;
    private final Clock clock;

    public SignedTokenCodec(@Value("${jwt.secret.key}") String secretKey, Clock clock) {
        this.key = Keys.hmacShaKeyFor(deriveKey(Base64.getDecoder().decode(secretKey)));
        this.clock = clock;
    }

    public String encode(String purpose, Map<String, Object> claims, Duration ttl) {
        Instant now = clock.instant();
        return Jwts.builder()
                .setClaims(claims)
                .setAudience(purpose)
                .setIssuedAt(Date.from(now))
                .setExpiration(Date.from(now.plus(ttl)))
                .signWith(key, SignatureAlgorithm.HS256)
                .compact();
    }

    // 서명이 틀렸거나 만료됐거나 다른 용도의 토큰이면 비어 있음
    public Optional<Claims> decode(String purpose, String token) {
        if (token == null || token.isBlank()) {
            return Optional.empty();
        }
        try {
            return Optional.of(Jwts.parserBuilder()
                    .setSigningKey(key)
                    .requireAudience(purpose)
                    .setClock(() -> Date.from(clock.instant()))
                    .build()
                    .parseClaimsJws(token)
                    .getBody());
        } catch (JwtException | IllegalArgumentException e) {
            return Optional.empty();
        }
    }

    private static byte[] deriveKey(byte[] secret) {
        try {
            Mac mac = Mac.getInstance("HmacSHA256");
            mac.init(new SecretKeySpec(secret, "HmacSHA256"));
            return mac.doFinal(KEY_LABEL.getBytes(StandardCharsets.UTF_8));
        } catch (GeneralSecurityException e) {
            throw new IllegalStateException("서명 키를 만들 수 없습니다.", e);
        }
    }
}
