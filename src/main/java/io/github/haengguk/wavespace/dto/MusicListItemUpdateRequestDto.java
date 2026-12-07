package io.github.haengguk.wavespace.dto;

// 요청 배열의 순서가 새 순서. 배열에 없는 기존 항목은 삭제
public record MusicListItemUpdateRequestDto(Long itemId, String note) {
}
