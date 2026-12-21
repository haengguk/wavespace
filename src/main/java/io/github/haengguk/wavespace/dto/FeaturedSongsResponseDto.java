package io.github.haengguk.wavespace.dto;

import java.util.List;

// 한 목록에 추천 곡과 인기 곡을 섞지 않음. 화면은 kind로 제목을 정함
public record FeaturedSongsResponseDto(Kind kind, List<SongResponseDto> songs) {

    public enum Kind {
        // 운영자가 직접 고른 곡
        RECOMMENDED,
        // 회원 평가가 많은 곡
        POPULAR
    }
}
