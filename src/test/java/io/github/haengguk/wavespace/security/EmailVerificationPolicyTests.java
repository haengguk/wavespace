package io.github.haengguk.wavespace.security;

import io.github.haengguk.wavespace.models.SocialProvider;
import io.github.haengguk.wavespace.models.User;
import io.github.haengguk.wavespace.models.UserRole;
import org.junit.jupiter.api.Test;
import org.springframework.test.util.ReflectionTestUtils;

import java.time.LocalDateTime;

import static org.assertj.core.api.Assertions.assertThat;

class EmailVerificationPolicyTests {

    private final EmailVerificationPolicy policy = new EmailVerificationPolicy(true);

    @Test
    void 비밀번호_가입_계정은_이메일이_없거나_미인증이면_대기_상태다() {
        User noEmail = new User("listener", "encoded");
        User unverified = new User("listener", "encoded");
        unverified.changeUnverifiedEmail("listener@mail.test");

        assertThat(policy.isPending(noEmail)).isTrue();
        assertThat(policy.isPending(unverified)).isTrue();
    }

    @Test
    void 이메일을_인증한_계정은_대기_상태가_아니다() {
        User user = new User("listener", "encoded");
        user.verifyEmail("listener@mail.test", LocalDateTime.now());

        assertThat(policy.isPending(user)).isFalse();
    }

    @Test
    void 소셜_가입_계정은_이메일이_미인증이어도_대상이_아니다() {
        User user = User.socialSignup("listener", SocialProvider.NAVER);
        user.changeUnverifiedEmail("listener@mail.test");

        assertThat(policy.isPending(user)).isFalse();
    }

    @Test
    void 서버에서_만든_관리자는_이메일이_없어도_대상이_아니다() {
        User admin = new User("operator", "encoded");
        ReflectionTestUtils.setField(admin, "role", UserRole.ADMIN);

        assertThat(policy.isPending(admin)).isFalse();
    }

    @Test
    void 탈퇴한_계정은_대상이_아니다() {
        User user = new User("listener", "encoded");
        user.setId(1L);
        user.withdraw("unusable");

        assertThat(policy.isPending(user)).isFalse();
    }

    @Test
    void 설정으로_끄면_아무_계정도_대기_상태가_아니다() {
        EmailVerificationPolicy disabled = new EmailVerificationPolicy(false);

        assertThat(disabled.isPending(new User("listener", "encoded"))).isFalse();
    }
}
