package io.github.haengguk.wavespace.dto;

// 공연에 확정 연결된 Wavespace 아티스트. 화면이 아티스트 페이지로 연결할 때 사용
public record ConcertArtistRefDto(Long itunesArtistId, String name) {
}
