package io.github.haengguk.wavespace.dto;

import io.github.haengguk.wavespace.models.ReviewTargetType;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Positive;

import java.time.LocalDate;

public record ListenRequestDto(
        @NotNull(message = "곡 또는 앨범 종류가 필요합니다.") ReviewTargetType type,
        @NotNull(message = "곡 또는 앨범 번호가 필요합니다.") @Positive(message = "곡 또는 앨범 번호가 올바르지 않습니다.") Long itunesId,
        @NotNull(message = "들은 날짜를 입력해주세요.") LocalDate listenedOn,
        boolean relisten) {
}
