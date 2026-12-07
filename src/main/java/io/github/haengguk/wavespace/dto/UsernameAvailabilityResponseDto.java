package io.github.haengguk.wavespace.dto;

// reason은 쓸 수 없을 때만 INVALID·RESERVED·TAKEN 중 하나, message는 그대로 보여 줄 안내 문구
public record UsernameAvailabilityResponseDto(boolean available, String reason, String message) {
}
