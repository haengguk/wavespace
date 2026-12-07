package io.github.haengguk.wavespace.dto;

// 공연 매칭 입력. 출연진은 상세를 받기 전이면 null
public record MatchableConcert(Long id, String title, String castText) {
}
