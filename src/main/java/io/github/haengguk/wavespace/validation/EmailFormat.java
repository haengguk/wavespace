package io.github.haengguk.wavespace.validation;

import jakarta.validation.Constraint;
import jakarta.validation.Payload;

import java.lang.annotation.Documented;
import java.lang.annotation.ElementType;
import java.lang.annotation.Retention;
import java.lang.annotation.RetentionPolicy;
import java.lang.annotation.Target;

// 254자 이하의 이메일 주소. 비어 있는 값은 통과시키고 필수 여부는 @NotBlank가 맡음
@Documented
@Constraint(validatedBy = EmailFormatValidator.class)
@Target(ElementType.FIELD)
@Retention(RetentionPolicy.RUNTIME)
public @interface EmailFormat {

    String message() default "올바른 이메일 주소를 입력해주세요.";

    Class<?>[] groups() default {};

    Class<? extends Payload>[] payload() default {};
}
