package io.github.haengguk.wavespace.config;

import org.springframework.context.annotation.Configuration;
import org.springframework.scheduling.annotation.EnableScheduling;

// 카탈로그 배치 설정과 무관하게 항상 켬. 개별 작업은 자신의 조건으로 등록 여부를 정함
@Configuration
@EnableScheduling
public class SchedulingConfig {
}
