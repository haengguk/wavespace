package io.github.haengguk.wavespace.security;

import io.jsonwebtoken.Claims;
import io.jsonwebtoken.Jwts;
import io.jsonwebtoken.SignatureAlgorithm;
import io.jsonwebtoken.security.Keys;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;

import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.time.ZoneId;
import java.time.ZoneOffset;
import java.util.Base64;
import java.util.Date;
import java.util.Map;
import java.util.Optional;

import static org.assertj.core.api.Assertions.assertThat;

class SignedTokenCodecTests {

    private static final String SECRET = "dGVzdC1vbmx5LWp3dC1zaWduaW5nLWtleS0zMi1ieXRlcy1taW5pbXVt";
    private static final String OTHER_SECRET = "b3RoZXItdGVzdC1vbmx5LXNpZ25pbmcta2V5LTMyLWJ5dGVzLW1pbg==";
    private static final Instant NOW = Instant.parse("2026-12-01T00:00:00Z");

    private MutableClock clock;
    private SignedTokenCodec codec;

    @BeforeEach
    void setUp() {
        clock = new MutableClock(NOW);
        codec = new SignedTokenCodec(SECRET, clock);
    }

    @Test
    void 서명한_값은_같은_용도로_다시_읽을_수_있다() {
        String token = codec.encode("purpose-a", Map.of("k", "v"), Duration.ofMinutes(5));

        Optional<Claims> claims = codec.decode("purpose-a", token);

        assertThat(claims).isPresent();
        assertThat(claims.get().get("k", String.class)).isEqualTo("v");
    }

    @Test
    void 만료되면_읽을_수_없다() {
        String token = codec.encode("purpose-a", Map.of("k", "v"), Duration.ofMinutes(5));

        clock.advance(Duration.ofMinutes(5).minusSeconds(1));
        assertThat(codec.decode("purpose-a", token)).isPresent();

        clock.advance(Duration.ofSeconds(2));
        assertThat(codec.decode("purpose-a", token)).isEmpty();
    }

    @Test
    void 다른_용도의_토큰으로는_통하지_않는다() {
        String token = codec.encode("purpose-a", Map.of("k", "v"), Duration.ofMinutes(5));

        assertThat(codec.decode("purpose-b", token)).isEmpty();
    }

    @Test
    void 변조했거나_다른_비밀값으로_서명한_토큰은_거절한다() {
        String token = codec.encode("purpose-a", Map.of("k", "v"), Duration.ofMinutes(5));
        String tampered = token.substring(0, token.length() - 2) + (token.endsWith("AA") ? "BB" : "AA");
        String foreign = new SignedTokenCodec(OTHER_SECRET, clock)
                .encode("purpose-a", Map.of("k", "v"), Duration.ofMinutes(5));

        assertThat(codec.decode("purpose-a", tampered)).isEmpty();
        assertThat(codec.decode("purpose-a", foreign)).isEmpty();
        assertThat(codec.decode("purpose-a", "not-a-jwt")).isEmpty();
        assertThat(codec.decode("purpose-a", "")).isEmpty();
        assertThat(codec.decode("purpose-a", null)).isEmpty();
    }

    @Test
    void 액세스_토큰_키와_분리되어_같은_비밀값의_액세스_토큰은_통하지_않는다() {
        String accessLike = Jwts.builder()
                .setSubject("1")
                .setAudience("purpose-a")
                .setExpiration(Date.from(NOW.plusSeconds(300)))
                .signWith(Keys.hmacShaKeyFor(Base64.getDecoder().decode(SECRET)),
                        SignatureAlgorithm.HS256)
                .compact();

        assertThat(codec.decode("purpose-a", accessLike)).isEmpty();
    }

    static class MutableClock extends Clock {

        private Instant now;

        MutableClock(Instant now) {
            this.now = now;
        }

        void advance(Duration duration) {
            now = now.plus(duration);
        }

        @Override
        public ZoneId getZone() {
            return ZoneOffset.UTC;
        }

        @Override
        public Clock withZone(ZoneId zone) {
            return this;
        }

        @Override
        public Instant instant() {
            return now;
        }
    }
}
