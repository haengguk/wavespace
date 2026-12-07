package io.github.haengguk.wavespace.mail;

import lombok.Getter;

// 메시지와 원인에 수신 주소나 응답 본문이 섞일 수 있어 상태 코드만 노출
@Getter
public class MailDeliveryException extends RuntimeException {

    private final Integer statusCode;

    public MailDeliveryException(String message, Integer statusCode) {
        super(message);
        this.statusCode = statusCode;
    }
}
