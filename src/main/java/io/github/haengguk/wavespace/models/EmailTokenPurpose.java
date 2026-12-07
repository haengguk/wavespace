package io.github.haengguk.wavespace.models;

import java.time.Duration;

public enum EmailTokenPurpose {

    VERIFY_EMAIL(Duration.ofHours(24)),
    // 메일함이 뚫린 경우의 노출 시간을 줄이려 짧게 유지
    RESET_PASSWORD(Duration.ofMinutes(30));

    private final Duration ttl;

    EmailTokenPurpose(Duration ttl) {
        this.ttl = ttl;
    }

    public Duration ttl() {
        return ttl;
    }
}
