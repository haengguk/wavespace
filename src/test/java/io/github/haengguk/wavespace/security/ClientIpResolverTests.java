package io.github.haengguk.wavespace.security;

import org.junit.jupiter.api.Test;
import org.springframework.mock.web.MockHttpServletRequest;

import static org.assertj.core.api.Assertions.assertThat;

class ClientIpResolverTests {

    @Test
    void 헤더가_설정되지_않으면_remoteAddr를_쓰고_헤더는_무시한다() {
        MockHttpServletRequest request = request("203.0.113.9");
        request.addHeader("CF-Connecting-IP", "198.51.100.1");

        assertThat(new ClientIpResolver("").resolve(request)).isEqualTo("203.0.113.9");
    }

    @Test
    void 설정한_헤더가_있으면_그_값을_쓴다() {
        MockHttpServletRequest request = request("127.0.0.1");
        request.addHeader("CF-Connecting-IP", " 198.51.100.1 ");

        assertThat(new ClientIpResolver("CF-Connecting-IP").resolve(request)).isEqualTo("198.51.100.1");
    }

    @Test
    void 설정한_헤더가_없거나_비어_있으면_remoteAddr로_돌아간다() {
        assertThat(new ClientIpResolver("CF-Connecting-IP").resolve(request("127.0.0.1"))).isEqualTo("127.0.0.1");

        MockHttpServletRequest blank = request("127.0.0.1");
        blank.addHeader("CF-Connecting-IP", "  ");
        assertThat(new ClientIpResolver("CF-Connecting-IP").resolve(blank)).isEqualTo("127.0.0.1");
    }

    @Test
    void 쉼표로_이어진_값은_가장_앞_주소만_쓴다() {
        MockHttpServletRequest request = request("127.0.0.1");
        request.addHeader("X-Forwarded-For", "198.51.100.1, 10.0.0.2");

        assertThat(new ClientIpResolver("X-Forwarded-For").resolve(request)).isEqualTo("198.51.100.1");
    }

    @Test
    void 지나치게_긴_값은_잘라_횟수_제한_키가_커지지_않게_한다() {
        MockHttpServletRequest request = request("127.0.0.1");
        request.addHeader("CF-Connecting-IP", "9".repeat(500));

        assertThat(new ClientIpResolver("CF-Connecting-IP").resolve(request)).hasSize(64);
    }

    private MockHttpServletRequest request(String remoteAddr) {
        MockHttpServletRequest request = new MockHttpServletRequest();
        request.setRemoteAddr(remoteAddr);
        return request;
    }
}
