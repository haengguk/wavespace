package io.github.haengguk.wavespace.dto;

import io.github.haengguk.wavespace.models.DigSource;

// previewUrl은 바뀔 수 있는 iTunes 주소라 저장하지 않고 조회 결과 그대로 전달
public record DigCardDto(DigSongDto song, String previewUrl, DigSource source, DigReasonDto reason) {
}
