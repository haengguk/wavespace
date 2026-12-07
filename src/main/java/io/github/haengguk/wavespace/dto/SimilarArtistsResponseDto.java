package io.github.haengguk.wavespace.dto;

import java.util.List;

// status: PENDING(아직 수집 전), FOUND, NONE, DISABLED(수집 설정 없음). 화면은 items가 비면 숨김
public record SimilarArtistsResponseDto(String status, List<SimilarArtistDto> items) {

    public static final String DISABLED = "DISABLED";

    public static SimilarArtistsResponseDto empty(String status) {
        return new SimilarArtistsResponseDto(status, List.of());
    }
}
