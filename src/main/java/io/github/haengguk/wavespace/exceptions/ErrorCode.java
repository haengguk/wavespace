package io.github.haengguk.wavespace.exceptions;

import lombok.Getter;
import org.springframework.http.HttpStatus;

@Getter
public enum ErrorCode {
    BAD_REQUEST(HttpStatus.BAD_REQUEST),
    UNAUTHORIZED(HttpStatus.UNAUTHORIZED),
    FORBIDDEN(HttpStatus.FORBIDDEN),
    // 일반 권한 없음과 구분해 화면이 정지 안내를 띄울 수 있게 별도 코드
    ACCOUNT_SUSPENDED(HttpStatus.FORBIDDEN),
    // 화면이 인증 대기 화면으로 보낼 수 있도록 일반 권한 없음과 구분
    EMAIL_NOT_VERIFIED(HttpStatus.FORBIDDEN),
    // 화면이 소셜 재인증 안내를 띄울 수 있도록 일반 권한 없음과 구분
    REAUTH_REQUIRED(HttpStatus.FORBIDDEN),
    NOT_FOUND(HttpStatus.NOT_FOUND),
    CONFLICT(HttpStatus.CONFLICT),
    PAYLOAD_TOO_LARGE(HttpStatus.PAYLOAD_TOO_LARGE),
    TOO_MANY_REQUESTS(HttpStatus.TOO_MANY_REQUESTS),
    METHOD_NOT_ALLOWED(HttpStatus.METHOD_NOT_ALLOWED),
    EXTERNAL_API_ERROR(HttpStatus.BAD_GATEWAY),
    EXTERNAL_API_UNAVAILABLE(HttpStatus.SERVICE_UNAVAILABLE),
    INTERNAL_ERROR(HttpStatus.INTERNAL_SERVER_ERROR);

    private final HttpStatus status;

    ErrorCode(HttpStatus status) {
        this.status = status;
    }
}
