package io.github.haengguk.wavespace.dto;

import java.util.List;

// 팔로우 추천 카드 한 장. 왜 추천했는지 보여 줄 근거(겹치는 장르, 최근 평가한 곡 표지)를 함께 담음
public record FollowSuggestionResponseDto(
        Long id,
        String username,
        String avatarPath,
        String bio,
        List<String> overlappingGenres,
        List<RecentSong> recentSongs) {

    public record RecentSong(Long songId, String title, String imageUrl) {
    }
}
