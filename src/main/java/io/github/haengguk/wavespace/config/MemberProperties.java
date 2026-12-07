package io.github.haengguk.wavespace.config;

import jakarta.validation.constraints.Min;
import org.springframework.boot.context.properties.ConfigurationProperties;
import org.springframework.boot.context.properties.bind.DefaultValue;
import org.springframework.validation.annotation.Validated;

// 회원 목록 설정. activeDays는 '활발한 순'이 세는 최근 리뷰 기간
@Validated
@ConfigurationProperties("wavespace.members")
public record MemberProperties(@DefaultValue("30") @Min(1) int activeDays) {
}
