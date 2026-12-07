package io.github.haengguk.wavespace.validation;

import jakarta.validation.Constraint;
import jakarta.validation.Payload;

import java.lang.annotation.Documented;
import java.lang.annotation.ElementType;
import java.lang.annotation.Retention;
import java.lang.annotation.RetentionPolicy;
import java.lang.annotation.Target;

// 8~72자. 비어 있는 값은 통과시키고 필수 여부는 @NotBlank가 맡음
@Documented
@Constraint(validatedBy = PasswordFormatValidator.class)
@Target(ElementType.FIELD)
@Retention(RetentionPolicy.RUNTIME)
public @interface PasswordFormat {

    String message() default "비밀번호는 8~72자로 입력해주세요.";

    Class<?>[] groups() default {};

    Class<? extends Payload>[] payload() default {};
}
