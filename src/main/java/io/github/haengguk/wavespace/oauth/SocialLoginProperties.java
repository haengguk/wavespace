package io.github.haengguk.wavespace.oauth;

import io.github.haengguk.wavespace.models.SocialProvider;
import org.springframework.boot.context.properties.ConfigurationProperties;
import org.springframework.boot.context.properties.bind.DefaultValue;
import org.springframework.util.StringUtils;

import java.util.ArrayList;
import java.util.List;

// 제공자 키는 환경 변수로만 주입. 키가 비어 있는 제공자는 등록하지 않음
@ConfigurationProperties("app.oauth")
public record SocialLoginProperties(
        // 제공자가 돌려보낼 콜백 주소의 기준. 운영은 API 도메인, 로컬은 Vite 프록시 주소
        @DefaultValue("") String redirectBaseUrl,
        @DefaultValue Credentials google,
        @DefaultValue Credentials naver,
        @DefaultValue Credentials kakao) {

    public record Credentials(@DefaultValue("") String clientId, @DefaultValue("") String clientSecret) {

        public boolean configured() {
            return StringUtils.hasText(clientId) && StringUtils.hasText(clientSecret);
        }
    }

    public Credentials credentialsOf(SocialProvider provider) {
        return switch (provider) {
            case GOOGLE -> google;
            case NAVER -> naver;
            case KAKAO -> kakao;
        };
    }

    public List<SocialProvider> enabledProviders() {
        List<SocialProvider> enabled = new ArrayList<>();
        for (SocialProvider provider : SocialProvider.values()) {
            if (credentialsOf(provider).configured()) {
                enabled.add(provider);
            }
        }
        return List.copyOf(enabled);
    }
}
