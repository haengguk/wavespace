package io.github.haengguk.wavespace.dto;

import java.util.List;

// 팔로우 추천 카드 한 장. 왜 추천했는지 보여 줄 근거(취향 일치, 겹치는 장르, 최근 평가한 곡 표지)를 함께 담음.
// matchPercent는 취향 이웃이라 맨 앞에 둔 회원만
public record FollowSuggestionResponseDto(
        Long id,
        String username,
        String avatarPath,
        String bio,
        List<String> overlappingGenres,
        List<RecentSong> recentSongs,
        Integer matchPercent) {

    public record RecentSong(Long songId, String title, String imageUrl) {
    }
}
