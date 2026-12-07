package io.github.haengguk.wavespace.dto;

// 공개 주소가 아니라 객체 키. 프론트가 미디어 기준 주소를 붙임
public record AvatarResponseDto(String avatarPath) {
}
