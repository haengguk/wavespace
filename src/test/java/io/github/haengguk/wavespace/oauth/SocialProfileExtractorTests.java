package io.github.haengguk.wavespace.oauth;

import io.github.haengguk.wavespace.models.SocialProvider;
import org.junit.jupiter.api.Test;
import org.springframework.security.core.authority.AuthorityUtils;
import org.springframework.security.oauth2.client.authentication.OAuth2AuthenticationToken;
import org.springframework.security.oauth2.core.oidc.OidcIdToken;
import org.springframework.security.oauth2.core.oidc.user.DefaultOidcUser;
import org.springframework.security.oauth2.core.user.DefaultOAuth2User;

import java.time.Instant;
import java.util.HashMap;
import java.util.List;
import java.util.Map;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

class SocialProfileExtractorTests {

    private final SocialProfileExtractor extractor = new SocialProfileExtractor();

    @Test
    void 구글은_sub를_식별자로_쓰고_email_verified가_참일_때만_인증된_주소로_본다() {
        SocialProfile profile = extractor.extract(google(Map.of(
                "sub", "g-123", "email", "Fan@Gmail.test", "email_verified", true)));

        assertThat(profile.provider()).isEqualTo(SocialProvider.GOOGLE);
        assertThat(profile.providerUserId()).isEqualTo("g-123");
        assertThat(profile.email()).isEqualTo("fan@gmail.test");
        assertThat(profile.emailVerified()).isTrue();
    }

    @Test
    void 구글_email_verified가_거짓이거나_없으면_미인증으로_본다() {
        assertThat(extractor.extract(google(Map.of(
                "sub", "g-1", "email", "fan@gmail.test", "email_verified", false))).emailVerified()).isFalse();
        assertThat(extractor.extract(google(Map.of(
                "sub", "g-1", "email", "fan@gmail.test"))).emailVerified()).isFalse();
    }

    @Test
    void 구글_email_verified가_문자열_true로_와도_인증된_것으로_본다() {
        assertThat(extractor.extract(google(Map.of(
                "sub", "g-1", "email", "fan@gmail.test", "email_verified", "true"))).emailVerified()).isTrue();
    }

    @Test
    void 이메일이_없거나_형식이_틀리면_이메일_없이_진행하고_인증도_취소한다() {
        SocialProfile missing = extractor.extract(google(Map.of("sub", "g-1", "email_verified", true)));
        SocialProfile malformed = extractor.extract(google(Map.of(
                "sub", "g-1", "email", "not an email", "email_verified", true)));

        assertThat(missing.email()).isNull();
        assertThat(missing.emailVerified()).isFalse();
        assertThat(malformed.email()).isNull();
        assertThat(malformed.emailVerified()).isFalse();
    }

    @Test
    void 네이버는_response_id를_식별자로_쓰고_이메일은_항상_미인증이다() {
        SocialProfile profile = extractor.extract(naver(Map.of(
                "response", Map.of("id", "n-456", "email", "Fan@Naver.test"))));

        assertThat(profile.provider()).isEqualTo(SocialProvider.NAVER);
        assertThat(profile.providerUserId()).isEqualTo("n-456");
        assertThat(profile.email()).isEqualTo("fan@naver.test");
        assertThat(profile.emailVerified()).isFalse();
    }

    @Test
    void 네이버가_이메일을_주지_않아도_가입을_진행할_수_있다() {
        SocialProfile profile = extractor.extract(naver(Map.of("response", Map.of("id", "n-456"))));

        assertThat(profile.email()).isNull();
    }

    @Test
    void 카카오는_숫자_id를_문자열_식별자로_쓰고_유효하고_인증된_이메일만_인증된_주소로_본다() {
        SocialProfile profile = extractor.extract(kakao(Map.of(
                "id", 3_141_592_653L,
                "kakao_account", Map.of("email", "Fan@Kakao.test", "is_email_valid", true, "is_email_verified", true))));

        assertThat(profile.provider()).isEqualTo(SocialProvider.KAKAO);
        assertThat(profile.providerUserId()).isEqualTo("3141592653");
        assertThat(profile.email()).isEqualTo("fan@kakao.test");
        assertThat(profile.emailVerified()).isTrue();
    }

    @Test
    void 카카오_이메일이_무효이거나_미인증이면_미인증으로_본다() {
        assertThat(extractor.extract(kakao(Map.of("id", 1L, "kakao_account", Map.of(
                "email", "fan@kakao.test", "is_email_valid", false, "is_email_verified", true))))
                .emailVerified()).isFalse();
        assertThat(extractor.extract(kakao(Map.of("id", 1L, "kakao_account", Map.of(
                "email", "fan@kakao.test", "is_email_valid", true, "is_email_verified", false))))
                .emailVerified()).isFalse();
    }

    @Test
    void 카카오_이메일_동의가_없어도_가입을_진행할_수_있다() {
        SocialProfile withoutAccount = extractor.extract(kakao(Map.of("id", 7L)));
        SocialProfile withoutEmail = extractor.extract(kakao(Map.of(
                "id", 7L, "kakao_account", Map.of("email_needs_agreement", true))));

        assertThat(withoutAccount.providerUserId()).isEqualTo("7");
        assertThat(withoutAccount.email()).isNull();
        assertThat(withoutEmail.email()).isNull();
        assertThat(withoutEmail.emailVerified()).isFalse();
    }

    @Test
    void 카카오_식별자가_숫자나_문자열이_아니면_거절한다() {
        assertThatThrownBy(() -> extractor.extract(kakao(Map.of("id", Map.of("nested", 1)))))
                .isInstanceOf(IllegalArgumentException.class);
    }

    @Test
    void 식별자가_없거나_응답_모양이_다르면_거절한다() {
        assertThatThrownBy(() -> extractor.extract(naver(Map.of("response", Map.of("email", "a@naver.test")))))
                .isInstanceOf(IllegalArgumentException.class);
        assertThatThrownBy(() -> extractor.extract(naver(Map.of("response", "not-a-map"))))
                .isInstanceOf(IllegalArgumentException.class);
        assertThatThrownBy(() -> extractor.extract(google(Map.of("email", "fan@gmail.test"))))
                .isInstanceOf(IllegalArgumentException.class);
        assertThatThrownBy(() -> extractor.extract(google(Map.of("sub", "x".repeat(256)))))
                .isInstanceOf(IllegalArgumentException.class);
    }

    @Test
    void 지원하지_않는_제공자는_거절한다() {
        DefaultOAuth2User user = new DefaultOAuth2User(AuthorityUtils.NO_AUTHORITIES, Map.of("id", "a-1"), "id");

        assertThatThrownBy(() -> extractor.extract(
                new OAuth2AuthenticationToken(user, AuthorityUtils.NO_AUTHORITIES, "apple")))
                .isInstanceOf(IllegalArgumentException.class);
    }

    private static OAuth2AuthenticationToken google(Map<String, Object> claims) {
        Map<String, Object> all = new HashMap<>(claims);
        all.putIfAbsent("iss", "https://accounts.google.com");
        OidcIdToken idToken = new OidcIdToken("token-value", Instant.now(), Instant.now().plusSeconds(60), all);
        DefaultOidcUser user = new DefaultOidcUser(AuthorityUtils.NO_AUTHORITIES, idToken, "iss");
        return new OAuth2AuthenticationToken(user, List.of(), "google");
    }

    private static OAuth2AuthenticationToken kakao(Map<String, Object> attributes) {
        DefaultOAuth2User user = new DefaultOAuth2User(AuthorityUtils.NO_AUTHORITIES, attributes, "id");
        return new OAuth2AuthenticationToken(user, List.of(), "kakao");
    }

    private static OAuth2AuthenticationToken naver(Map<String, Object> attributes) {
        DefaultOAuth2User user = new DefaultOAuth2User(AuthorityUtils.NO_AUTHORITIES, attributes, "response");
        return new OAuth2AuthenticationToken(user, List.of(), "naver");
    }
}
