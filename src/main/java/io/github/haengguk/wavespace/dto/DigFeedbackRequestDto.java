package io.github.haengguk.wavespace.dto;

import io.github.haengguk.wavespace.models.DigAction;
import io.github.haengguk.wavespace.models.DigSeedKind;
import io.github.haengguk.wavespace.models.DigSource;
import jakarta.validation.constraints.NotNull;

// source와 출처 값은 세션 카드가 준 그대로. 서버가 다시 확인해 맞지 않으면 비워서 저장. seedArtistId는 iTunes 아티스트 ID.
// seedKind는 통계용이라 값 자체는 확인하지 않고, 시드가 확인됐을 때만 저장
public record DigFeedbackRequestDto(
        @NotNull(message = "판단을 선택해주세요.")
        DigAction action,
        DigSource source,
        Long seedArtistId,
        DigSeedKind seedKind,
        Long viaUserId,
        Long viaListId) {
}
