package io.github.haengguk.wavespace.dto;

import java.time.LocalDateTime;
import java.util.List;

// reviewTargets·ratingDistribution·funnel·activeMembers는 기간 안 값,
// signupMethods·preferredGenres·recentSignups는 지금 회원(탈퇴 제외) 기준
public record AdminStatsEngagementResponseDto(
        LocalDateTime generatedAt,
        AdminStatsRangeDto range,
        List<KeyCount> reviewTargets,
        List<RatingCount> ratingDistribution,
        List<KeyCount> signupMethods,
        List<KeyCount> preferredGenres,
        Funnel funnel,
        List<ActiveMember> activeMembers,
        List<RecentSignup> recentSignups) {

    public record KeyCount(String key, long count) {
    }

    // ratingHalf는 반 별 단위(1~10)
    public record RatingCount(int ratingHalf, long count) {
    }

    // 기간 안 가입자(이후 탈퇴 포함)의 깔때기. 단계마다 앞 단계를 모두 지난 회원만 셈.
    // 인증은 비밀번호 가입만 이메일 인증, 소셜 가입은 제공자 본인 확인으로 통과.
    // returnEligible은 팔로우까지 지났고 가입 다음 날부터 7일 창이 끝났으며 그 창 전체에 방문 기록이 있는 회원, returned는 그중 다시 온 회원
    public record Funnel(
            long signups,
            long verified,
            long onboarded,
            long rated,
            long followed,
            long returnEligible,
            long returned) {
    }

    public record ActiveMember(long id, String username, String avatarPath, long activityCount) {
    }

    public record RecentSignup(long id, String username, String avatarPath, LocalDateTime createdAt,
            String signupMethod) {
    }
}
