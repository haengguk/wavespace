package io.github.haengguk.wavespace.mail;

import org.springframework.boot.context.properties.ConfigurationProperties;
import org.springframework.boot.context.properties.bind.DefaultValue;

@ConfigurationProperties("app.mail")
public record MailProperties(
        // resend | log
        @DefaultValue("log") String provider,
        @DefaultValue("") String from,
        @DefaultValue("") String resendApiKey,
        @DefaultValue("https://api.resend.com") String resendBaseUrl,
        // false면 요청 스레드에서 바로 발송. 테스트처럼 결과를 곧바로 확인해야 할 때만 사용
        @DefaultValue("true") boolean async) {
}
