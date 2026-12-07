package io.github.haengguk.wavespace.mail;

public interface MailSender {

    // 발송에 실패하면 MailDeliveryException
    void send(MailMessage message);
}
