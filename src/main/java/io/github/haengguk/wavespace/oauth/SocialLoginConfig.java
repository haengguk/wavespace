package io.github.haengguk.wavespace.oauth;

import org.springframework.boot.context.properties.EnableConfigurationProperties;
import org.springframework.context.annotation.Configuration;

// 설정값 바인딩은 키 유무와 상관없이 항상 켬. 제공자 목록 API가 빈 목록을 돌려주려면 필요
@Configuration
@EnableConfigurationProperties(SocialLoginProperties.class)
public class SocialLoginConfig {
}
