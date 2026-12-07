package io.github.haengguk.wavespace.dto;

import java.time.LocalDateTime;

public record SuspensionResponseDto(Long userId, LocalDateTime suspendedUntil, String reason) {
}
