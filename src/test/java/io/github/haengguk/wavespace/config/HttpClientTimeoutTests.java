package io.github.haengguk.wavespace.config;

import com.sun.net.httpserver.HttpServer;
import org.junit.jupiter.api.Test;
import org.springframework.boot.autoconfigure.AutoConfigurations;
import org.springframework.boot.autoconfigure.http.client.HttpClientAutoConfiguration;
import org.springframework.boot.autoconfigure.web.client.RestClientAutoConfiguration;
import org.springframework.boot.test.context.runner.ApplicationContextRunner;
import org.springframework.core.io.ClassPathResource;
import org.springframework.core.io.support.PropertiesLoaderUtils;
import org.springframework.web.client.ResourceAccessException;
import org.springframework.web.client.RestClient;

import java.io.IOException;
import java.net.InetSocketAddress;
import java.util.Properties;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

class HttpClientTimeoutTests {

    private final ApplicationContextRunner contextRunner = new ApplicationContextRunner()
            .withConfiguration(AutoConfigurations.of(HttpClientAutoConfiguration.class,
                    RestClientAutoConfiguration.class));

    @Test
    void 애플리케이션_설정에_외부_호출_타임아웃이_지정되어_있다() throws IOException {
        Properties properties = PropertiesLoaderUtils.loadProperties(new ClassPathResource("application.properties"));

        assertThat(properties.getProperty("spring.http.client.connect-timeout")).isEqualTo("2s");
        assertThat(properties.getProperty("spring.http.client.read-timeout")).isEqualTo("5s");
    }

    @Test
    void 자동_구성된_RestClient는_읽기_타임아웃_설정을_따른다() throws IOException {
        HttpServer server = HttpServer.create(new InetSocketAddress("127.0.0.1", 0), 0);
        server.createContext("/slow", exchange -> {
            try {
                Thread.sleep(1500);
                exchange.sendResponseHeaders(200, -1);
            } catch (InterruptedException e) {
                Thread.currentThread().interrupt();
            } finally {
                exchange.close();
            }
        });
        server.start();

        try {
            contextRunner
                    .withPropertyValues("spring.http.client.read-timeout=300ms")
                    .run(context -> {
                        RestClient client = context.getBean(RestClient.Builder.class)
                                .baseUrl("http://127.0.0.1:" + server.getAddress().getPort())
                                .build();

                        long start = System.nanoTime();
                        assertThatThrownBy(() -> client.get().uri("/slow").retrieve().toBodilessEntity())
                                .isInstanceOf(ResourceAccessException.class);
                        long elapsedMillis = (System.nanoTime() - start) / 1_000_000;

                        assertThat(elapsedMillis).isLessThan(1200);
                    });
        } finally {
            server.stop(0);
        }
    }
}
