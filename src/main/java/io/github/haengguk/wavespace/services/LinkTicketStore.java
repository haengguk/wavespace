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

// 소셜 계정 연결 시작용 1회용 티켓. 연결 시작은 브라우저 이동이라 액세스 토큰을 실을 수 없어 티켓으로 사용자를 확인.
// 원문은 보관하지 않고 SHA-256 해시만 메모리(Caffeine)에 둠. 인스턴스가 하나라는 전제이며 재시작하면 모두 무효
@Component
public class LinkTicketStore {

    public static final Duration TTL = Duration.ofMinutes(2);
    static final long MAX_TICKETS = 10_000;
    private static final int TICKET_BYTES = 32;

    private final Cache<String, Long> tickets;
    private final SecureRandom secureRandom = new SecureRandom();

    @Autowired
    public LinkTicketStore() {
        this(Ticker.systemTicker());
    }

    LinkTicketStore(Ticker ticker) {
        this.tickets = Caffeine.newBuilder()
                .ticker(ticker)
                .expireAfterWrite(TTL)
                .maximumSize(MAX_TICKETS)
                .build();
    }

    public String issue(Long userId) {
        byte[] bytes = new byte[TICKET_BYTES];
        secureRandom.nextBytes(bytes);
        String raw = Base64.getUrlEncoder().withoutPadding().encodeToString(bytes);
        tickets.put(hash(raw), userId);
        return raw;
    }

    // 꺼내는 즉시 제거해 같은 티켓을 두 번 쓸 수 없음
    public Optional<Long> consume(String rawTicket) {
        if (rawTicket == null || rawTicket.isBlank()) {
            return Optional.empty();
        }
        return Optional.ofNullable(tickets.asMap().remove(hash(rawTicket)));
    }

    private static String hash(String raw) {
        try {
            byte[] digest = MessageDigest.getInstance("SHA-256").digest(raw.getBytes(StandardCharsets.UTF_8));
            return HexFormat.of().formatHex(digest);
        } catch (NoSuchAlgorithmException e) {
            throw new IllegalStateException("SHA-256을 사용할 수 없습니다.", e);
        }
    }
}
