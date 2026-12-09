package io.github.haengguk.wavespace.dto;

import java.util.List;

// 회원 목록·검색의 한 행. 이메일·가입 시각은 담지 않음. recentReviewCount는 활발한 순일 때만 값이 있음.
// matchPercent는 로그인했고 그 회원이 내 취향 이웃일 때만(새벽 계산 기준)
public record MemberResponseDto(
        Long id,
        String username,
        String avatarPath,
        String bio,
        long reviewCount,
        long followerCount,
        List<String> genres,
        boolean followedByMe,
        Long recentReviewCount,
        Integer matchPercent) {
}
