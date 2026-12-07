package io.github.haengguk.wavespace.services;

import com.github.benmanes.caffeine.cache.Cache;
import com.github.benmanes.caffeine.cache.Caffeine;
import com.github.benmanes.caffeine.cache.Ticker;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.stereotype.Component;

import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.security.SecureRandom;
import java.time.Duration;
import java.util.Base64;
import java.util.HexFormat;
import java.util.Optional;

// 로그인한 사용자가 소셜 로그인 화면으로 떠나기 전에 받는 1회용 티켓. 시작 요청은 브라우저 이동이라 액세스 토큰을 실을 수 없어
// 티켓으로 사용자를 확인. 원문은 HttpOnly 쿠키로만 브라우저에 전달하고, 서버에는 SHA-256 해시만 메모리(Caffeine)에 둠.
// 인스턴스가 하나라는 전제이며 재시작하면 모두 무효
@Component
public class SocialIntentStore {

    public static final Duration TTL = Duration.ofMinutes(2);
    static final long MAX_TICKETS = 10_000;
    private static final int TICKET_BYTES = 32;

    // LINK: 기존 계정에 소셜 계정 연결, REAUTH: 비밀번호 없는 계정의 민감 작업 전 본인 확인
    public enum Purpose {
        LINK,
        REAUTH
    }

    private final Cache<String, Intent> tickets;
    private final SecureRandom secureRandom = new SecureRandom();

    @Autowired
    public SocialIntentStore() {
        this(Ticker.systemTicker());
    }

    SocialIntentStore(Ticker ticker) {
        this.tickets = Caffeine.newBuilder()
                .ticker(ticker)
                .expireAfterWrite(TTL)
                .maximumSize(MAX_TICKETS)
                .build();
    }

    public String issue(Long userId, Purpose purpose) {
        byte[] bytes = new byte[TICKET_BYTES];
        secureRandom.nextBytes(bytes);
        String raw = Base64.getUrlEncoder().withoutPadding().encodeToString(bytes);
        tickets.put(hash(raw), new Intent(userId, purpose));
        return raw;
    }

    // 꺼내는 즉시 제거해 같은 티켓을 두 번 쓸 수 없음. 목적이 다르면 쓰지 못하고 그대로 소진
    public Optional<Long> consume(String rawTicket, Purpose purpose) {
        if (rawTicket == null || rawTicket.isBlank()) {
            return Optional.empty();
        }
        return Optional.ofNullable(tickets.asMap().remove(hash(rawTicket)))
                .filter(intent -> intent.purpose() == purpose)
                .map(Intent::userId);
    }

    private static String hash(String raw) {
        try {
            byte[] digest = MessageDigest.getInstance("SHA-256").digest(raw.getBytes(StandardCharsets.UTF_8));
            return HexFormat.of().formatHex(digest);
        } catch (NoSuchAlgorithmException e) {
            throw new IllegalStateException("SHA-256을 사용할 수 없습니다.", e);
        }
    }

    private record Intent(Long userId, Purpose purpose) {
    }
}
