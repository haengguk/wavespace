package io.github.haengguk.wavespace.security;

import io.github.haengguk.wavespace.models.UserRole;

// 인증된 요청의 주체. 엔티티 대신 식별자와 역할만 서비스 계층에 넘김
public record AuthUser(Long id, String username, UserRole role, boolean emailVerificationPending) {

    public AuthUser(Long id, String username) {
        this(id, username, UserRole.USER);
    }

    public AuthUser(Long id, String username, UserRole role) {
        this(id, username, role, false);
    }

    public boolean isAdmin() {
        return role == UserRole.ADMIN;
    }
}
