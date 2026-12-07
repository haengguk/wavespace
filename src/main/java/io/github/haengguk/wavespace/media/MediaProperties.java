package io.github.haengguk.wavespace.media;

import org.springframework.boot.context.properties.ConfigurationProperties;
import org.springframework.boot.context.properties.bind.DefaultValue;
import org.springframework.util.unit.DataSize;

@ConfigurationProperties("app.media")
public record MediaProperties(
        // 꺼져 있으면 업로드는 503, 삭제는 생략
        @DefaultValue("false") boolean enabled,
        @DefaultValue("") String accountId,
        @DefaultValue("") String accessKeyId,
        @DefaultValue("") String secretAccessKey,
        @DefaultValue("") String bucket,
        @DefaultValue("2MB") DataSize maxUploadSize) {
}
