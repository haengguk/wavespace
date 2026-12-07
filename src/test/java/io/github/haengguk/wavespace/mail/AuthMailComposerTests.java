package io.github.haengguk.wavespace.mail;

import org.junit.jupiter.api.Test;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

class AuthMailComposerTests {

    @Test
    void 제목에는_설정한_사이트_이름이_들어간다() {
        AuthMailComposer composer = new AuthMailComposer("뮤직로그", "https://app.test/");

        assertThat(composer.verification("a@mail.test", "tok").subject()).isEqualTo("[뮤직로그] 이메일 인증");
        assertThat(composer.passwordReset("a@mail.test", "fan", "tok").subject())
                .isEqualTo("[뮤직로그] 아이디·비밀번호 찾기");
    }

    @Test
    void 링크는_기준_주소의_끝_슬래시를_정리하고_토큰을_쿼리로_붙인다() {
        AuthMailComposer composer = new AuthMailComposer("Wavespace", "https://app.test/");

        MailMessage verify = composer.verification("a@mail.test", "tok-1");
        MailMessage reset = composer.passwordReset("a@mail.test", "fan", "tok-2");

        assertThat(verify.to()).isEqualTo("a@mail.test");
        assertThat(verify.text()).contains("https://app.test/verify-email?token=tok-1").contains("24시간");
        assertThat(verify.html()).contains("https://app.test/verify-email?token=tok-1");
        assertThat(reset.text()).contains("https://app.test/reset-password?token=tok-2").contains("30분")
                .contains("아이디: fan");
    }

    @Test
    void 로그인_아이디가_없는_소셜_전용_계정은_아이디_대신_가입_방식을_안내한다() {
        AuthMailComposer composer = new AuthMailComposer("Wavespace", "https://app.test");

        MailMessage reset = composer.passwordReset("a@mail.test", null, "tok");

        assertThat(reset.text()).doesNotContain("아이디:").doesNotContain("null").contains("소셜 로그인으로 가입한 계정");
        assertThat(reset.html()).doesNotContain("아이디:").doesNotContain("null").contains("소셜 로그인으로 가입한 계정");
    }

    @Test
    void HTML_본문은_사용자_입력을_이스케이프하고_외부_이미지를_넣지_않는다() {
        AuthMailComposer composer = new AuthMailComposer("<b>Wavespace</b>", "https://app.test");

        MailMessage reset = composer.passwordReset("a@mail.test", "<script>alert(1)</script>", "tok");

        assertThat(reset.html()).doesNotContain("<script>").contains("&lt;script&gt;")
                .doesNotContain("<b>Wavespace</b>").doesNotContain("<img").doesNotContain("<link")
                .doesNotContain("src=");
        assertThat(reset.html()).contains("<!doctype html>").contains("lang=\"ko\"");
    }

    @Test
    void 기준_주소가_http_https가_아니면_시작할_수_없다() {
        assertThatThrownBy(() -> new AuthMailComposer("Wavespace", "javascript:alert(1)"))
                .isInstanceOf(IllegalStateException.class);
        assertThatThrownBy(() -> new AuthMailComposer("Wavespace", "ftp://app.test"))
                .isInstanceOf(IllegalStateException.class);
    }
}
