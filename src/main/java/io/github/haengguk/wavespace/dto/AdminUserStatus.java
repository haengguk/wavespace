package io.github.haengguk.wavespace.dto;

import java.time.LocalDateTime;

// 탈퇴가 정지보다 우선. 기한이 지난 정지는 활동으로 봄
public enum AdminUserStatus {
    ACTIVE,
    SUSPENDED,
    WITHDRAWN;

    public static AdminUserStatus of(LocalDateTime deletedAt, LocalDateTime suspendedUntil, LocalDateTime now) {
        if (deletedAt != null) {
            return WITHDRAWN;
        }
        return suspendedUntil != null && suspendedUntil.isAfter(now) ? SUSPENDED : ACTIVE;
    }
}
