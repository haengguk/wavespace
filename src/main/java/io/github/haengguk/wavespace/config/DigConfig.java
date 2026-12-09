package io.github.haengguk.wavespace.config;

import org.springframework.boot.context.properties.EnableConfigurationProperties;
import org.springframework.context.annotation.Configuration;

@Configuration
@EnableConfigurationProperties({DigSessionProperties.class, DigWeeklyProperties.class})
public class DigConfig {
}
