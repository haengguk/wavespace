package io.github.haengguk.wavespace.oauth;

import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.ValueSource;

import static org.assertj.core.api.Assertions.assertThat;

class SafeRedirectPathTests {

    @ParameterizedTest
    @ValueSource(strings = {"/", "/songs/1", "/profile?tab=settings", "/search?term=a%20b&page=2", "/a/b#frag"})
    void 같은_사이트_안의_상대_경로는_그대로_받는다(String path) {
        assertThat(SafeRedirectPath.sanitize(path)).isEqualTo(path);
    }

    @ParameterizedTest
    @ValueSource(strings = {
            "//evil.example", "//evil.example/path", "/\\evil.example", "\\\\evil.example",
            "https://evil.example", "http://evil.example/a", "javascript:alert(1)", "evil.example/a", "songs/1",
            "/ok\\..\\evil", "/a\r\nSet-Cookie: x=y", "/a\u0000b", "/a\tb"})
    void 외부_주소와_우회_표현은_루트로_바꾼다(String path) {
        assertThat(SafeRedirectPath.sanitize(path)).isEqualTo("/");
    }

    @Test
    void 비어_있거나_없거나_너무_길면_루트로_바꾼다() {
        assertThat(SafeRedirectPath.sanitize(null)).isEqualTo("/");
        assertThat(SafeRedirectPath.sanitize("")).isEqualTo("/");
        assertThat(SafeRedirectPath.sanitize("/" + "a".repeat(512))).isEqualTo("/");
        assertThat(SafeRedirectPath.sanitize("/" + "a".repeat(511))).hasSize(512);
    }
}
