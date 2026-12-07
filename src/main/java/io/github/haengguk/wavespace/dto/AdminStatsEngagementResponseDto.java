package io.github.haengguk.wavespace.dto;

import java.time.LocalDateTime;
import java.util.List;

// reviewTargets·ratingDistribution·firstActions·activeMembers는 기간 안 값,
// signupMethods·preferredGenres·recentSignups는 지금 회원(탈퇴 제외) 기준
public record AdminStatsEngagementResponseDto(
        LocalDateTime generatedAt,
        AdminStatsRangeDto range,
        List<KeyCount> reviewTargets,
        List<RatingCount> ratingDistribution,
        List<KeyCount> signupMethods,
        List<KeyCount> preferredGenres,
        FirstActions firstActions,
        List<ActiveMember> activeMembers,
        List<RecentSignup> recentSignups) {

    public record KeyCount(String key, long count) {
    }

    // ratingHalf는 반 별 단위(1~10)
    public record RatingCount(int ratingHalf, long count) {
    }

    // 순서가 있는 깔때기가 아니라 각각의 비율. returnedWithinWeek의 분모는 7일 창이 끝나고 기록이 있는 가입자
    public record FirstActions(
            long signups,
            AdminStatsShareDto onboarded,
            AdminStatsShareDto rated,
            AdminStatsShareDto followed,
            AdminStatsShareDto returnedWithinWeek) {
    }

    public record ActiveMember(long id, String username, long activityCount) {
    }

    public record RecentSignup(long id, String username, LocalDateTime createdAt, String signupMethod) {
    }
}
