package io.github.haengguk.wavespace.dto;

// 저장된 곡의 장르별 곡 수
public record GenreCountResponseDto(String genre, long songCount) {
}
