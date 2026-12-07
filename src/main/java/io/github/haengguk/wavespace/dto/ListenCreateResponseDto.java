package io.github.haengguk.wavespace.dto;

// 기록을 남기면 그 대상은 나중에 듣기에서 빠지므로, 실제로 빠졌는지 함께 알려 줌
public record ListenCreateResponseDto(ListenResponseDto listen, boolean removedFromListenLater) {
}
