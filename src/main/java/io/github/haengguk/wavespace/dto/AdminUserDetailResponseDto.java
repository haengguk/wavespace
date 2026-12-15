package io.github.haengguk.wavespace.dto;

import io.github.haengguk.wavespace.models.ReportTargetType;
import io.github.haengguk.wavespace.models.SignupMethod;
import io.github.haengguk.wavespace.models.SocialProvider;
import io.github.haengguk.wavespace.models.UserRole;

import java.time.LocalDate;
import java.time.LocalDateTime;
import java.util.List;

// 정지 기한·사유는 지금 정지 중일 때만. 지난 정지는 관리 기록에 남음. avatarPath는 탈퇴 회원이면 null
public record AdminUserDetailResponseDto(
        Long id,
        String username,
        String avatarPath,
        UserRole role,
        AdminUserStatus status,
        LocalDateTime createdAt,
        SignupMethod signupMethod,
        LocalDateTime withdrawnAt,
        LocalDateTime suspendedUntil,
        String suspensionReason,
        Account account,
        Visits visits,
        Activity activity,
        List<WeekActivity> weeklyActivity,
        DigActions digActions,
        List<Writing> recentWritings,
        ReceivedReports reports,
        List<AdminAuditPageResponseDto.Item> auditLogs) {

    // loginId는 소셜 전용·탈퇴 계정이면 null. emailMasked는 서버에서 가린 값, 이메일이 없으면 null.
    // activeSessions는 로그인된 기기(세션 묶음) 수
    public record Account(
            String loginId,
            String emailMasked,
            boolean emailVerified,
            boolean hasPassword,
            List<Identity> identities,
            LocalDateTime onboardedAt,
            LocalDateTime termsAgreedAt,
            long activeSessions) {
    }

    public record Identity(SocialProvider provider, LocalDateTime linkedAt, LocalDateTime lastLoginAt) {
    }

    // dates는 from~to 안의 방문한 날. from은 이번 주를 포함한 26주의 첫 월요일, to는 오늘.
    // visitsSince는 서비스 전체 방문 기록이 시작된 날, 그보다 앞선 칸은 안 온 날이 아니라 기록 전
    public record Visits(
            LocalDate lastVisitDate,
            LocalDate from,
            LocalDate to,
            List<LocalDate> dates,
            LocalDate visitsSince) {
    }

    // 평가·글·댓글(3종 합)·리스트는 삭제되지 않은 것, 팔로워·팔로잉은 탈퇴하지 않은 상대만
    public record Activity(
            long reviews,
            long posts,
            long comments,
            long lists,
            long listens,
            long followers,
            long following) {
    }

    // 이번 주를 포함한 12주, 오래된 주부터. 주마다 새로 쓴 수(활동 합계와 같은 기준), 팔로워는 새로 생긴 수
    public record WeekActivity(LocalDate weekStart, long reviews, long posts, long comments, long lists,
            long listens, long followers) {
    }

    // 디깅 판단 기록의 곡마다 마지막 판단
    public record DigActions(long save, long skip, long rate) {
    }

    // 삭제된 것도 포함. 댓글의 path는 부모 화면, 부모가 삭제되면 댓글도 deleted
    public record Writing(
            ReportTargetType type,
            Long id,
            String title,
            String preview,
            LocalDateTime createdAt,
            String path,
            boolean deleted,
            boolean hiddenByAdmin) {
    }

    // 수는 신고 건 기준. recent는 대상별로 묶어 마지막 신고가 최근인 순
    public record ReceivedReports(long received, long hidden, long dismissed, List<ReportedTarget> recent) {
    }

    // status: 접수된 신고가 하나라도 있으면 RECEIVED, 아니면 숨김 처리 여부로 HIDDEN·DISMISSED
    public record ReportedTarget(
            ReportTargetType type,
            Long id,
            String title,
            String preview,
            String path,
            boolean deleted,
            ReportedTargetStatus status,
            long reportCount,
            LocalDateTime lastReportedAt) {
    }

    public enum ReportedTargetStatus {
        RECEIVED,
        HIDDEN,
        DISMISSED
    }
}
