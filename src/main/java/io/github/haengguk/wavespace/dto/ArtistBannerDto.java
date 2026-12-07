package io.github.haengguk.wavespace.dto;

import io.github.haengguk.wavespace.models.ArtistMediaSource;

// 아티스트 머리말 배경 사진. 채우는 칸은 ArtistImageDto와 같은 규칙이고 focusY는 세로 잘림 기준점(0~100)
public record ArtistBannerDto(ArtistMediaSource source, String url, String fileName, int focusY, String author,
        String license, String licenseUrl) {
}
