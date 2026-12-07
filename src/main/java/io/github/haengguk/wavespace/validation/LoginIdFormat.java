package io.github.haengguk.wavespace.validation;

import jakarta.validation.Constraint;
import jakarta.validation.Payload;

import java.lang.annotation.Documented;
import java.lang.annotation.ElementType;
import java.lang.annotation.Retention;
import java.lang.annotation.RetentionPolicy;
import java.lang.annotation.Target;

// 새로 정하는 로그인 아이디만 4~30자의 영문 소문자·숫자·밑줄. 비어 있는 값은 통과시키고 필수 여부는 쓰는 쪽이 판단
@Documented
@Constraint(validatedBy = LoginIdFormatValidator.class)
@Target(ElementType.FIELD)
@Retention(RetentionPolicy.RUNTIME)
public @interface LoginIdFormat {

    String message() default "아이디는 4~30자의 영문 소문자, 숫자, 밑줄(_)만 사용할 수 있습니다.";

    Class<?>[] groups() default {};

    Class<? extends Payload>[] payload() default {};
}
