package io.github.haengguk.wavespace.mail;

import org.springframework.http.HttpHeaders;
import org.springframework.http.MediaType;
import org.springframework.web.client.RestClient;
import org.springframework.web.client.RestClientException;
import org.springframework.web.client.RestClientResponseException;

import java.util.List;
import java.util.Map;

// Resend HTTP API 호출. 시간 제한은 자동 구성된 RestClient.Builder의 spring.http.client.* 설정을 따름
public class ResendMailSender implements MailSender {

    private final RestClient restClient;
    private final String from;

    public ResendMailSender(RestClient.Builder builder, MailProperties properties) {
        if (properties.resendApiKey().isBlank()) {
            throw new IllegalStateException("app.mail.provider=resend에는 RESEND_API_KEY가 필요합니다.");
        }
        if (properties.from().isBlank()) {
            throw new IllegalStateException("app.mail.provider=resend에는 APP_MAIL_FROM이 필요합니다.");
        }
        this.from = properties.from();
        this.restClient = builder
                .baseUrl(properties.resendBaseUrl())
                .defaultHeader(HttpHeaders.AUTHORIZATION, "Bearer " + properties.resendApiKey())
                .build();
    }

    @Override
    public void send(MailMessage message) {
        Map<String, Object> body = Map.of(
                "from", from,
                "to", List.of(message.to()),
                "subject", message.subject(),
                "text", message.text(),
                "html", message.html());
        try {
            restClient.post()
                    .uri("/emails")
                    .contentType(MediaType.APPLICATION_JSON)
                    .body(body)
                    .retrieve()
                    .toBodilessEntity();
        } catch (RestClientResponseException e) {
            throw new MailDeliveryException("Resend 응답 오류", e.getStatusCode().value());
        } catch (RestClientException e) {
            throw new MailDeliveryException("Resend 연결 오류", null);
        }
    }
}
