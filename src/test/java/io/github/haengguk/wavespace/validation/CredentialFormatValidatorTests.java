package io.github.haengguk.wavespace.validation;

import org.junit.jupiter.api.Test;

import static org.assertj.core.api.Assertions.assertThat;

class CredentialFormatValidatorTests {

    private final UsernameFormatValidator usernameValidator = new UsernameFormatValidator();
    private final PasswordFormatValidator passwordValidator = new PasswordFormatValidator();

    @Test
    void 아이디는_한글_영문_숫자_밑줄_2에서_20자만_통과한다() {
        assertThat(usernameValidator.isValid("ab", null)).isTrue();
        assertThat(usernameValidator.isValid("a".repeat(20), null)).isTrue();
        assertThat(usernameValidator.isValid("음악_Lover_01", null)).isTrue();

        assertThat(usernameValidator.isValid("a", null)).isFalse();
        assertThat(usernameValidator.isValid("a".repeat(21), null)).isFalse();
        assertThat(usernameValidator.isValid("a-b", null)).isFalse();
        assertThat(usernameValidator.isValid("a b", null)).isFalse();
        assertThat(usernameValidator.isValid("ㅋㅋ", null)).isFalse();
        assertThat(usernameValidator.isValid("ab\n", null)).isFalse();
    }

    @Test
    void 아이디가_비어_있으면_필수_검사에_맡기고_통과시킨다() {
        assertThat(usernameValidator.isValid(null, null)).isTrue();
        assertThat(usernameValidator.isValid("", null)).isTrue();
        assertThat(usernameValidator.isValid("   ", null)).isTrue();
    }

    @Test
    void 비밀번호는_8에서_72자이고_72바이트를_넘지_않아야_한다() {
        assertThat(passwordValidator.isValid("1234567", null)).isFalse();
        assertThat(passwordValidator.isValid("12345678", null)).isTrue();
        assertThat(passwordValidator.isValid("a".repeat(72), null)).isTrue();
        assertThat(passwordValidator.isValid("a".repeat(73), null)).isFalse();
        assertThat(passwordValidator.isValid("가".repeat(24), null)).isTrue();
        assertThat(passwordValidator.isValid("가".repeat(25), null)).isFalse();
    }

    @Test
    void 비밀번호가_null이거나_빈_문자열이면_통과시키고_공백만_있으면_길이로_판단한다() {
        assertThat(passwordValidator.isValid(null, null)).isTrue();
        assertThat(passwordValidator.isValid("", null)).isTrue();
        assertThat(passwordValidator.isValid("   ", null)).isFalse();
    }
}
