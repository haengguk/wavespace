package io.github.haengguk.wavespace.dto;

// 아티스트 화면에서 로그인 사용자에게만 보이는 내 상태
public record ArtistStatusResponseDto(boolean listenLater) {
}
