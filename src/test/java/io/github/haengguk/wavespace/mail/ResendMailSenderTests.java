package io.github.haengguk.wavespace.mail;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.sun.net.httpserver.HttpServer;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.web.client.RestClient;

import java.io.IOException;
import java.net.InetAddress;
import java.net.InetSocketAddress;
import java.nio.charset.StandardCharsets;
import java.util.concurrent.atomic.AtomicReference;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

class ResendMailSenderTests {

    private static final MailMessage MESSAGE = new MailMessage(
            "to@mail.test", "[Wavespace] 이메일 인증", "본문 https://app.test/verify-email?token=abc", "<p>본문</p>");

    private final ObjectMapper objectMapper = new ObjectMapper();
    private HttpServer server;
    private final AtomicReference<String> authorization = new AtomicReference<>();
    private final AtomicReference<String> contentType = new AtomicReference<>();
    private final AtomicReference<String> path = new AtomicReference<>();
    private final AtomicReference<String> body = new AtomicReference<>();
    private volatile int responseStatus = 200;

    @BeforeEach
    void startServer() throws IOException {
        server = HttpServer.create(new InetSocketAddress(InetAddress.getLoopbackAddress(), 0), 0);
        server.createContext("/", exchange -> {
            authorization.set(exchange.getRequestHeaders().getFirst("Authorization"));
            contentType.set(exchange.getRequestHeaders().getFirst("Content-Type"));
            path.set(exchange.getRequestURI().getPath());
            body.set(new String(exchange.getRequestBody().readAllBytes(), StandardCharsets.UTF_8));
            byte[] response = "{\"detail\":\"to@mail.test secret\"}".getBytes(StandardCharsets.UTF_8);
            exchange.sendResponseHeaders(responseStatus, response.length);
            exchange.getResponseBody().write(response);
            exchange.close();
        });
        server.start();
    }

    @AfterEach
    void stopServer() {
        server.stop(0);
    }

    @Test
    void Bearer_키와_JSON_본문으로_emails_엔드포인트를_호출한다() throws Exception {
        sender("re_test_key", "Wavespace <noreply@mail.test>").send(MESSAGE);

        assertThat(path.get()).isEqualTo("/emails");
        assertThat(authorization.get()).isEqualTo("Bearer re_test_key");
        assertThat(contentType.get()).startsWith("application/json");
        JsonNode json = objectMapper.readTree(body.get());
        assertThat(json.get("from").asText()).isEqualTo("Wavespace <noreply@mail.test>");
        assertThat(json.get("to").get(0).asText()).isEqualTo("to@mail.test");
        assertThat(json.get("subject").asText()).isEqualTo("[Wavespace] 이메일 인증");
        assertThat(json.get("text").asText()).isEqualTo(MESSAGE.text());
        assertThat(json.get("html").asText()).isEqualTo(MESSAGE.html());
    }

    @Test
    void 오류_응답은_상태_코드만_담은_예외가_되고_응답_본문과_주소는_드러나지_않는다() {
        responseStatus = 422;

        assertThatThrownBy(() -> sender("re_test_key", "noreply@mail.test").send(MESSAGE))
                .isInstanceOf(MailDeliveryException.class)
                .hasFieldOrPropertyWithValue("statusCode", 422)
                .satisfies(e -> {
                    assertThat(e.getMessage()).doesNotContain("to@mail.test").doesNotContain("secret");
                    assertThat(e.getCause()).isNull();
                });
    }

    @Test
    void 연결할_수_없으면_상태_코드_없는_예외가_된다() {
        server.stop(0);

        assertThatThrownBy(() -> sender("re_test_key", "noreply@mail.test").send(MESSAGE))
                .isInstanceOf(MailDeliveryException.class)
                .hasFieldOrPropertyWithValue("statusCode", null);
    }

    @Test
    void API_키나_보내는_주소가_비어_있으면_만들_수_없다() {
        assertThatThrownBy(() -> sender("", "noreply@mail.test"))
                .isInstanceOf(IllegalStateException.class).hasMessageContaining("RESEND_API_KEY");
        assertThatThrownBy(() -> sender("re_test_key", ""))
                .isInstanceOf(IllegalStateException.class).hasMessageContaining("APP_MAIL_FROM");
    }

    @Test
    void 메일_본문은_문자열_표현에_나타나지_않는다() {
        assertThat(MESSAGE.toString()).doesNotContain("token=").doesNotContain("to@mail.test");
    }

    private ResendMailSender sender(String apiKey, String from) {
        String baseUrl = "http://127.0.0.1:" + server.getAddress().getPort();
        return new ResendMailSender(RestClient.builder(), new MailProperties("resend", from, apiKey, baseUrl, true));
    }
}
