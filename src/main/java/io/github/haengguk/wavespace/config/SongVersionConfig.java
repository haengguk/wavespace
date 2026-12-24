package io.github.haengguk.wavespace.config;

import org.springframework.boot.context.properties.EnableConfigurationProperties;
import org.springframework.context.annotation.Configuration;

@Configuration
@EnableConfigurationProperties(SongVersionProperties.class)
public class SongVersionConfig {
}
