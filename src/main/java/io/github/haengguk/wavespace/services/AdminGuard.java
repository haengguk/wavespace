package io.github.haengguk.wavespace.services;

import io.github.haengguk.wavespace.exceptions.BusinessException;
import io.github.haengguk.wavespace.exceptions.ErrorCode;
import io.github.haengguk.wavespace.models.User;
import io.github.haengguk.wavespace.repositories.UserRepository;
import org.springframework.stereotype.Component;

// /api/admin/** 경로 권한과 별개로 서비스 계층에서 DB의 현재 역할을 다시 확인
@Component
public class AdminGuard {

    private final UserRepository userRepository;

    public AdminGuard(UserRepository userRepository) {
        this.userRepository = userRepository;
    }

    public User requireAdmin(Long userId) {
        return userRepository.findById(userId)
                .filter(user -> !user.isWithdrawn())
                .filter(User::isAdmin)
                .orElseThrow(() -> new BusinessException(ErrorCode.FORBIDDEN, "관리자만 사용할 수 있습니다."));
    }
}
