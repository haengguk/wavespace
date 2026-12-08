package io.github.haengguk.wavespace.dto;

import io.github.haengguk.wavespace.models.DigAction;
import io.github.haengguk.wavespace.models.DigSource;
import jakarta.validation.constraints.NotNull;

// source와 출처 값은 세션 카드가 준 그대로. 서버가 다시 확인해 맞지 않으면 비워서 저장. seedArtistId는 iTunes 아티스트 ID
public record DigFeedbackRequestDto(
        @NotNull(message = "판단을 선택해주세요.")
        DigAction action,
        DigSource source,
        Long seedArtistId,
        Long viaUserId,
        Long viaListId) {
}
