package io.github.haengguk.wavespace.security;

import io.github.haengguk.wavespace.models.User;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Component;

// 이메일 인증 전 이용 제한의 적용 여부. 메일 발송 장애처럼 인증 자체가 불가능할 때 운영에서 끌 수 있도록 설정으로 분리
@Component
public class EmailVerificationPolicy {

    private final boolean required;

    public EmailVerificationPolicy(@Value("${app.auth.email-verification-required:true}") boolean required) {
        this.required = required;
    }

    public boolean isRequired() {
        return required;
    }

    public boolean isPending(User user) {
        return required && user.isEmailVerificationPending();
    }
}
