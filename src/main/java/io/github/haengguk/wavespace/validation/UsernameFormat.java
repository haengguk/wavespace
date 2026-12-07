package io.github.haengguk.wavespace.validation;

import jakarta.validation.Constraint;
import jakarta.validation.Payload;

import java.lang.annotation.Documented;
import java.lang.annotation.ElementType;
import java.lang.annotation.Retention;
import java.lang.annotation.RetentionPolicy;
import java.lang.annotation.Target;

// 2~20자의 한글·영문·숫자·밑줄. 비어 있는 값은 통과시키고 필수 여부는 @NotBlank가 맡음
@Documented
@Constraint(validatedBy = UsernameFormatValidator.class)
@Target(ElementType.FIELD)
@Retention(RetentionPolicy.RUNTIME)
public @interface UsernameFormat {

    String MESSAGE = "사용자 이름은 2~20자의 한글, 영문, 숫자, 밑줄(_)만 사용할 수 있습니다.";

    String message() default MESSAGE;

    Class<?>[] groups() default {};

    Class<? extends Payload>[] payload() default {};
}
