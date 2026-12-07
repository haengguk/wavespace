package io.github.haengguk.wavespace.exceptions;

import lombok.Getter;

@Getter
public class RateLimitExceededException extends BusinessException {

    public static final String MESSAGE = "요청이 너무 많습니다. 잠시 후 다시 시도해주세요.";

    private final long retryAfterSeconds;

    public RateLimitExceededException(long retryAfterSeconds) {
        super(ErrorCode.TOO_MANY_REQUESTS, MESSAGE);
        this.retryAfterSeconds = retryAfterSeconds;
    }
}
