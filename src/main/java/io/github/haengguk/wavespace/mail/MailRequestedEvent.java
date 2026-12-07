package io.github.haengguk.wavespace.mail;

// 트랜잭션 안에서 발행하고 커밋된 뒤에만 발송
public record MailRequestedEvent(MailMessage message) {
}
