package io.github.haengguk.wavespace.dto;

import io.github.haengguk.wavespace.models.User;
import io.github.haengguk.wavespace.models.UserRole;

import java.util.List;

public record AuthUserDto(Long id, String username, UserRole role, boolean onboardingCompleted, String email,
        boolean emailVerified, boolean hasPassword, List<String> linkedProviders, String avatarPath,
        boolean emailVerificationPending) {

    public static AuthUserDto from(User user, List<String> linkedProviders, boolean emailVerificationPending) {
        return new AuthUserDto(user.getId(), user.getUsername(), user.getRole(), user.isOnboardingCompleted(),
                user.getEmail(), user.isEmailVerified(), user.hasPassword(), linkedProviders, user.getAvatarPath(),
                emailVerificationPending);
    }
}
