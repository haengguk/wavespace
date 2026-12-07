package io.github.haengguk.wavespace.config;

import org.junit.jupiter.api.Test;

import java.util.List;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatCode;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

class SecurityConfigOriginPatternTests {

    @Test
    void 와일드카드만_있는_패턴은_시작을_막는다() {
        assertThatThrownBy(() -> SecurityConfig.validateOriginPatterns(List.of("*")))
                .isInstanceOf(IllegalStateException.class);
        assertThatThrownBy(() -> SecurityConfig.validateOriginPatterns(List.of("https://app.example.com", " * ")))
                .isInstanceOf(IllegalStateException.class);
    }

    @Test
    void 호스트_전체를_여는_패턴도_막는다() {
        assertThatThrownBy(() -> SecurityConfig.validateOriginPatterns(List.of("https://*")))
                .isInstanceOf(IllegalStateException.class);
        assertThatThrownBy(() -> SecurityConfig.validateOriginPatterns(List.of("http://*")))
                .isInstanceOf(IllegalStateException.class);
    }

    @Test
    void 허용_목록이_비어_있으면_시작을_막는다() {
        assertThatThrownBy(() -> SecurityConfig.validateOriginPatterns(List.of()))
                .isInstanceOf(IllegalStateException.class);
        assertThatThrownBy(() -> SecurityConfig.validateOriginPatterns(List.of(" ")))
                .isInstanceOf(IllegalStateException.class);
    }

    @Test
    void 서브도메인_패턴과_로컬_주소는_허용한다() {
        assertThatCode(() -> SecurityConfig.validateOriginPatterns(
                List.of("https://*.pages.dev", "http://localhost:5173"))).doesNotThrowAnyException();
        assertThat(SecurityConfig.validateOriginPatterns(List.of(" http://localhost:5173 ")))
                .containsExactly("http://localhost:5173");
    }
}
