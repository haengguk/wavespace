package io.github.haengguk.wavespace.dto;

import jakarta.validation.constraints.NotNull;

import java.time.LocalDate;

public record ListenUpdateRequestDto(
        @NotNull(message = "들은 날짜를 입력해주세요.") LocalDate listenedOn,
        boolean relisten) {
}
