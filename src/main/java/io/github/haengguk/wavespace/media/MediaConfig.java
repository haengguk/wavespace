package io.github.haengguk.wavespace.media;

import org.springframework.boot.context.properties.EnableConfigurationProperties;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.scheduling.concurrent.ThreadPoolTaskExecutor;
import software.amazon.awssdk.auth.credentials.AwsBasicCredentials;
import software.amazon.awssdk.auth.credentials.StaticCredentialsProvider;
import software.amazon.awssdk.core.checksums.RequestChecksumCalculation;
import software.amazon.awssdk.core.checksums.ResponseChecksumValidation;
import software.amazon.awssdk.http.urlconnection.UrlConnectionHttpClient;
import software.amazon.awssdk.regions.Region;
import software.amazon.awssdk.services.s3.S3Client;
import software.amazon.awssdk.services.s3.S3Configuration;

import java.net.URI;
import java.time.Duration;
import java.util.Map;
import java.util.concurrent.Executor;
import java.util.concurrent.ThreadPoolExecutor;

@Configuration
@EnableConfigurationProperties(MediaProperties.class)
public class MediaConfig {

    public static final String MEDIA_EXECUTOR = "mediaExecutor";

    // 켜 두고 값을 빠뜨린 설정은 첫 업로드가 아니라 시작 단계에서 실패
    @Bean
    public MediaStorage mediaStorage(MediaProperties properties) {
        if (!properties.enabled()) {
            return new DisabledMediaStorage();
        }
        Map<String, String> required = Map.of(
                "R2_ACCOUNT_ID", properties.accountId(),
                "R2_MEDIA_ACCESS_KEY_ID", properties.accessKeyId(),
                "R2_MEDIA_SECRET_ACCESS_KEY", properties.secretAccessKey(),
                "R2_MEDIA_BUCKET", properties.bucket());
        required.forEach((name, value) -> {
            if (value.isBlank()) {
                throw new IllegalStateException("app.media.enabled=true에는 " + name + "이 필요합니다.");
            }
        });
        return new R2MediaStorage(r2Client(properties), properties.bucket());
    }

    private static S3Client r2Client(MediaProperties properties) {
        return S3Client.builder()
                .endpointOverride(URI.create("https://" + properties.accountId() + ".r2.cloudflarestorage.com"))
                .region(Region.of("auto"))
                .credentialsProvider(StaticCredentialsProvider.create(
                        AwsBasicCredentials.create(properties.accessKeyId(), properties.secretAccessKey())))
                .serviceConfiguration(S3Configuration.builder()
                        .pathStyleAccessEnabled(true)
                        // 기본 chunked 전송은 R2에서 서명 불일치(403)
                        .chunkedEncodingEnabled(false)
                        .build())
                // 최근 SDK가 기본으로 붙이는 CRC 체크섬 헤더를 R2가 거부하는 경우가 있어 필요할 때만 계산
                .requestChecksumCalculation(RequestChecksumCalculation.WHEN_REQUIRED)
                .responseChecksumValidation(ResponseChecksumValidation.WHEN_REQUIRED)
                .httpClient(UrlConnectionHttpClient.builder()
                        .connectionTimeout(Duration.ofSeconds(2))
                        .socketTimeout(Duration.ofSeconds(10))
                        .build())
                .build();
    }

    // 커밋 뒤 삭제가 DB 연결을 쥔 채 R2 응답을 기다리지 않도록 요청 스레드와 분리. 대기열이 차면 버리고 고아 정리에 맡김
    @Bean(MEDIA_EXECUTOR)
    public Executor mediaExecutor() {
        ThreadPoolTaskExecutor executor = new ThreadPoolTaskExecutor();
        executor.setThreadNamePrefix("media-delete-");
        executor.setCorePoolSize(1);
        executor.setMaxPoolSize(1);
        executor.setQueueCapacity(100);
        executor.setRejectedExecutionHandler(new ThreadPoolExecutor.AbortPolicy());
        executor.setWaitForTasksToCompleteOnShutdown(true);
        executor.setAwaitTerminationSeconds(5);
        return executor;
    }
}
