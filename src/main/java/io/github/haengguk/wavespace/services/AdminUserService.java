package io.github.haengguk.wavespace.services;

import io.github.haengguk.wavespace.dto.AdminUserDetailResponseDto;
import io.github.haengguk.wavespace.dto.AdminUserDetailResponseDto.Account;
import io.github.haengguk.wavespace.dto.AdminUserDetailResponseDto.Activity;
import io.github.haengguk.wavespace.dto.AdminUserDetailResponseDto.DigActions;
import io.github.haengguk.wavespace.dto.AdminUserDetailResponseDto.Identity;
import io.github.haengguk.wavespace.dto.AdminUserDetailResponseDto.ReceivedReports;
import io.github.haengguk.wavespace.dto.AdminUserDetailResponseDto.ReportedTarget;
import io.github.haengguk.wavespace.dto.AdminUserDetailResponseDto.ReportedTargetStatus;
import io.github.haengguk.wavespace.dto.AdminUserDetailResponseDto.Visits;
import io.github.haengguk.wavespace.dto.AdminUserDetailResponseDto.WeekActivity;
import io.github.haengguk.wavespace.dto.AdminUserDetailResponseDto.Writing;
import io.github.haengguk.wavespace.dto.AdminUserFilter;
import io.github.haengguk.wavespace.dto.AdminUserPageResponseDto;
import io.github.haengguk.wavespace.dto.AdminUserPageResponseDto.VisitWindow;
import io.github.haengguk.wavespace.dto.AdminUserSort;
import io.github.haengguk.wavespace.dto.AdminUserStatus;
import io.github.haengguk.wavespace.exceptions.BusinessException;
import io.github.haengguk.wavespace.exceptions.ErrorCode;
import io.github.haengguk.wavespace.media.MediaDeleteRequested;
import io.github.haengguk.wavespace.models.AdminAuditAction;
import io.github.haengguk.wavespace.models.AdminAuditTargetType;
import io.github.haengguk.wavespace.models.ReportTargetType;
import io.github.haengguk.wavespace.models.SignupMethod;
import io.github.haengguk.wavespace.models.SocialProvider;
import io.github.haengguk.wavespace.models.User;
import io.github.haengguk.wavespace.models.UserRole;
import io.github.haengguk.wavespace.repositories.AdminUserRepository;
import io.github.haengguk.wavespace.repositories.AdminUserRepository.ActivityCounts;
import io.github.haengguk.wavespace.repositories.AdminUserRepository.DigActionCounts;
import io.github.haengguk.wavespace.repositories.AdminUserRepository.ReportCounts;
import io.github.haengguk.wavespace.repositories.AdminUserRepository.ReportedTargetRow;
import io.github.haengguk.wavespace.repositories.AdminUserRepository.Search;
import io.github.haengguk.wavespace.repositories.AdminUserRepository.SearchKind;
import io.github.haengguk.wavespace.repositories.AdminUserRepository.TargetRow;
import io.github.haengguk.wavespace.repositories.AdminUserRepository.UserRow;
import io.github.haengguk.wavespace.repositories.AdminUserRepository.WeekActivityRow;
import io.github.haengguk.wavespace.repositories.RefreshTokenRepository;
import io.github.haengguk.wavespace.repositories.UserRepository;
import io.github.haengguk.wavespace.services.ReportTargetLoader.TargetKey;
import org.springframework.context.ApplicationEventPublisher;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageRequest;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.Clock;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.util.ArrayList;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Set;
import java.util.regex.Pattern;
import java.util.stream.Collectors;

// 관리자 회원 조회, 모든 기기 로그아웃, 프로필 사진 삭제. 한 페이지의 마지막 방문·평가 수·글 수·받은 신고 수는 종류별로 쿼리 한 번씩
@Service
@Transactional(readOnly = true)
public class AdminUserService {

    static final int DEFAULT_PAGE_SIZE = 20;
    static final int MAX_PAGE_SIZE = 50;
    // 목록 행의 최근 방문 칸 수와 상세 방문 달력·주별 활동의 주 수(이번 주 포함)
    static final int LIST_VISIT_DAYS = 30;
    static final int VISIT_WEEKS = 26;
    static final int ACTIVITY_WEEKS = 12;
    static final int RECENT_WRITINGS = 10;
    static final int RECENT_REPORTED_TARGETS = 5;
    static final int RECENT_AUDIT_LOGS = 20;
    private static final Pattern USER_NUMBER = Pattern.compile("#?\\d+");

    private final AdminGuard adminGuard;
    private final AdminUserRepository adminUserRepository;
    private final UserRepository userRepository;
    private final RefreshTokenRepository refreshTokenRepository;
    private final RefreshTokenService refreshTokenService;
    private final ReportTargetLoader targetLoader;
    private final AdminAuditService auditService;
    private final AdminAuditLogger auditLogger;
    private final ApplicationEventPublisher eventPublisher;
    private final Clock clock;

    public AdminUserService(AdminGuard adminGuard, AdminUserRepository adminUserRepository,
            UserRepository userRepository, RefreshTokenRepository refreshTokenRepository,
            RefreshTokenService refreshTokenService, ReportTargetLoader targetLoader, AdminAuditService auditService,
            AdminAuditLogger auditLogger, ApplicationEventPublisher eventPublisher, Clock clock) {
        this.adminGuard = adminGuard;
        this.adminUserRepository = adminUserRepository;
        this.userRepository = userRepository;
        this.refreshTokenRepository = refreshTokenRepository;
        this.refreshTokenService = refreshTokenService;
        this.targetLoader = targetLoader;
        this.auditService = auditService;
        this.auditLogger = auditLogger;
        this.eventPublisher = eventPublisher;
        this.clock = clock;
    }

    public AdminUserPageResponseDto list(Long adminId, String q, AdminUserFilter filter, AdminUserSort sort,
            int page, int size) {
        adminGuard.requireAdmin(adminId);
        int pageSize = size < 1 ? DEFAULT_PAGE_SIZE : Math.min(size, MAX_PAGE_SIZE);
        int pageNumber = Math.max(page, 0);
        LocalDateTime now = LocalDateTime.now(clock);

        Page<UserRow> rows = adminUserRepository.browse(parseSearch(q), filter, sort, now,
                PageRequest.of(pageNumber, pageSize));
        List<Long> ids = rows.getContent().stream().map(UserRow::id).toList();
        LocalDate today = now.toLocalDate();
        VisitWindow window = new VisitWindow(today.minusDays(LIST_VISIT_DAYS - 1), today,
                adminUserRepository.visitsSince());
        if (ids.isEmpty()) {
            return new AdminUserPageResponseDto(List.of(), rows.getNumber(), rows.getSize(), rows.getTotalElements(),
                    rows.getTotalPages(), window);
        }
        Map<Long, LocalDate> lastVisits = adminUserRepository.lastVisits(ids);
        Map<Long, List<LocalDate>> recentVisits = adminUserRepository.visitDatesByUser(ids, window.from(),
                window.to());
        Map<Long, Long> reviewCounts = adminUserRepository.liveReviewCounts(ids);
        Map<Long, Long> postCounts = adminUserRepository.livePostCounts(ids);
        Map<Long, Long> reportCounts = adminUserRepository.receivedReportCounts(ids);

        List<AdminUserPageResponseDto.Row> items = rows.getContent().stream()
                .map(row -> {
                    AdminUserStatus status = AdminUserStatus.of(row.deletedAt(), row.suspendedUntil(), now);
                    return new AdminUserPageResponseDto.Row(
                            row.id(),
                            row.username(),
                            status == AdminUserStatus.WITHDRAWN ? null : row.avatarKey(),
                            UserRole.valueOf(row.role()),
                            status,
                            row.createdAt(),
                            SignupMethod.valueOf(row.signupMethod()),
                            lastVisits.get(row.id()),
                            reviewCounts.getOrDefault(row.id(), 0L),
                            postCounts.getOrDefault(row.id(), 0L),
                            reportCounts.getOrDefault(row.id(), 0L),
                            status == AdminUserStatus.SUSPENDED ? row.suspendedUntil() : null,
                            recentVisits.getOrDefault(row.id(), List.of()));
                })
                .toList();
        return new AdminUserPageResponseDto(items, rows.getNumber(), rows.getSize(), rows.getTotalElements(),
                rows.getTotalPages(), window);
    }

    // 탈퇴 회원도 기록은 볼 수 있음
    public AdminUserDetailResponseDto detail(Long adminId, Long userId) {
        adminGuard.requireAdmin(adminId);
        User user = userRepository.findById(userId)
                .orElseThrow(() -> new BusinessException(ErrorCode.NOT_FOUND, "사용자를 찾을 수 없습니다."));
        LocalDateTime now = LocalDateTime.now(clock);
        AdminUserStatus status = AdminUserStatus.of(user.getDeletedAt(), user.getSuspendedUntil(), now);
        boolean suspended = status == AdminUserStatus.SUSPENDED;

        List<TargetRow> writings = adminUserRepository.recentWritings(userId, RECENT_WRITINGS);
        List<ReportedTargetRow> reported = adminUserRepository.recentReportedTargets(userId,
                RECENT_REPORTED_TARGETS);
        List<TargetKey> keys = new ArrayList<>();
        writings.forEach(row -> keys.add(keyOf(row.targetType(), row.targetId())));
        reported.forEach(row -> keys.add(keyOf(row.targetType(), row.targetId())));
        Map<TargetKey, ReportTarget> targets = keys.isEmpty() ? Map.of()
                : targetLoader.loadAll(ReportTargetLoader.group(keys));

        return new AdminUserDetailResponseDto(
                user.getId(),
                user.getUsername(),
                user.getAvatarPath(),
                user.getRole(),
                status,
                user.getCreatedAt(),
                user.getSignupMethod(),
                user.getDeletedAt(),
                suspended ? user.getSuspendedUntil() : null,
                suspended ? user.getSuspensionReason() : null,
                account(user, now),
                visits(userId, now.toLocalDate()),
                activity(userId),
                weeklyActivity(userId, now.toLocalDate()),
                digActions(userId),
                writings(userId, writings, targets),
                receivedReports(userId, reported, targets),
                auditService.recentForSubject(userId, RECENT_AUDIT_LOGS));
    }

    // 액세스 토큰은 만료(최대 15분)까지 남음. 정지와 달리 필터가 거르지 않음
    @Transactional
    public void revokeSessions(Long adminId, Long userId, String note) {
        User admin = adminGuard.requireAdmin(adminId);
        User target = userRepository.findByIdForUpdate(userId)
                .filter(user -> !user.isWithdrawn())
                .orElseThrow(() -> new BusinessException(ErrorCode.NOT_FOUND, "사용자를 찾을 수 없습니다."));
        if (target.getId().equals(admin.getId())) {
            throw new BusinessException(ErrorCode.BAD_REQUEST, "자기 자신은 로그아웃시킬 수 없습니다.");
        }
        if (target.isAdmin()) {
            throw new BusinessException(ErrorCode.FORBIDDEN, "관리자 계정은 로그아웃시킬 수 없습니다.");
        }

        long families = refreshTokenRepository.countActiveFamilies(target.getId(), LocalDateTime.now(clock));
        refreshTokenService.revokeAll(target.getId());
        auditLogger.record(admin, AdminAuditAction.USER_SESSIONS_REVOKE, AdminAuditTargetType.USER, target.getId(),
                target.getId(), normalizeNote(note), Map.of("revokedFamilies", families));
    }

    // 부적절한 사진만 지우고 계정은 그대로. 객체는 커밋 뒤 삭제, 감사 기록에는 지운 키를 남김
    @Transactional
    public void removeAvatar(Long adminId, Long userId, String reason) {
        User admin = adminGuard.requireAdmin(adminId);
        User target = userRepository.findByIdForUpdate(userId)
                .filter(user -> !user.isWithdrawn())
                .orElseThrow(() -> new BusinessException(ErrorCode.NOT_FOUND, "사용자를 찾을 수 없습니다."));
        if (target.getId().equals(admin.getId())) {
            throw new BusinessException(ErrorCode.BAD_REQUEST, "내 사진은 프로필 수정에서 지워 주세요.");
        }
        if (target.isAdmin()) {
            throw new BusinessException(ErrorCode.FORBIDDEN, "관리자 계정의 사진은 지울 수 없습니다.");
        }
        String previous = target.replaceAvatarKey(null);
        if (previous == null) {
            throw new BusinessException(ErrorCode.CONFLICT, "지울 프로필 사진이 없습니다.");
        }
        eventPublisher.publishEvent(new MediaDeleteRequested(previous));
        auditLogger.record(admin, AdminAuditAction.USER_AVATAR_REMOVE, AdminAuditTargetType.USER, target.getId(),
                target.getId(), reason.strip(), Map.of("avatarKey", previous));
    }

    // @가 있으면 이메일 정확 일치, #42나 숫자만이면 회원 번호, 그 밖은 사용자 이름 포함·로그인 아이디 정확 일치
    static Search parseSearch(String q) {
        if (q == null || q.isBlank()) {
            return Search.NONE;
        }
        String text = q.strip();
        if (text.contains("@")) {
            return new Search(SearchKind.EMAIL, text.toLowerCase(Locale.ROOT), null);
        }
        if (USER_NUMBER.matcher(text).matches()) {
            return new Search(SearchKind.ID, null, userNumber(text));
        }
        return new Search(SearchKind.NAME, text.toLowerCase(Locale.ROOT), null);
    }

    // 앞 2글자 + ***(앞부분이 2글자 이하면 1글자), 도메인은 그대로
    static String maskEmail(String email) {
        if (email == null) {
            return null;
        }
        int at = email.lastIndexOf('@');
        if (at <= 0) {
            return "***";
        }
        String local = email.substring(0, at);
        int keep = local.codePointCount(0, local.length()) <= 2 ? 1 : 2;
        return local.substring(0, local.offsetByCodePoints(0, keep)) + "***" + email.substring(at);
    }

    // long 범위를 넘는 번호는 어떤 회원과도 맞지 않는 값으로
    private static long userNumber(String text) {
        try {
            return Long.parseLong(text.startsWith("#") ? text.substring(1) : text);
        } catch (NumberFormatException e) {
            return -1L;
        }
    }

    private static String normalizeNote(String note) {
        return note == null || note.isBlank() ? null : note.strip();
    }

    private Account account(User user, LocalDateTime now) {
        List<Identity> identities = adminUserRepository.identities(user.getId()).stream()
                .map(row -> new Identity(SocialProvider.valueOf(row.provider()), row.linkedAt(), row.lastLoginAt()))
                .toList();
        return new Account(
                user.getLoginId(),
                maskEmail(user.getEmail()),
                user.isEmailVerified(),
                user.hasPassword(),
                identities,
                user.getOnboardedAt(),
                user.getTermsAgreedAt(),
                refreshTokenRepository.countActiveFamilies(user.getId(), now));
    }

    private Visits visits(Long userId, LocalDate today) {
        LocalDate from = AdminStatsPeriod.weekStart(today).minusWeeks(VISIT_WEEKS - 1L);
        return new Visits(
                adminUserRepository.lastVisits(List.of(userId)).get(userId),
                from,
                today,
                adminUserRepository.visitDates(userId, from, today),
                adminUserRepository.visitsSince());
    }

    // 빈 주는 0으로 채워 늘 12주
    private List<WeekActivity> weeklyActivity(Long userId, LocalDate today) {
        LocalDate thisWeek = AdminStatsPeriod.weekStart(today);
        LocalDate fromWeek = thisWeek.minusWeeks(ACTIVITY_WEEKS - 1L);
        Map<LocalDate, WeekActivityRow> rows = adminUserRepository.weeklyActivity(userId, fromWeek).stream()
                .collect(Collectors.toMap(WeekActivityRow::weekStart, row -> row));
        List<WeekActivity> weeks = new ArrayList<>();
        for (LocalDate week = fromWeek; !week.isAfter(thisWeek); week = week.plusWeeks(1)) {
            WeekActivityRow row = rows.get(week);
            weeks.add(row == null ? new WeekActivity(week, 0, 0, 0, 0, 0, 0)
                    : new WeekActivity(week, row.reviews(), row.posts(), row.comments(), row.lists(), row.listens(),
                            row.followers()));
        }
        return weeks;
    }

    private DigActions digActions(Long userId) {
        DigActionCounts counts = adminUserRepository.digActions(userId);
        return new DigActions(counts.save(), counts.skip(), counts.rate());
    }

    private Activity activity(Long userId) {
        ActivityCounts counts = adminUserRepository.activity(userId);
        return new Activity(counts.reviews(), counts.posts(), counts.comments(), counts.lists(), counts.listens(),
                counts.followers(), counts.following());
    }

    private List<Writing> writings(Long userId, List<TargetRow> rows, Map<TargetKey, ReportTarget> targets) {
        if (rows.isEmpty()) {
            return List.of();
        }
        Set<TargetKey> hidden = adminUserRepository.hiddenTargets(userId).stream()
                .map(row -> keyOf(row.targetType(), row.targetId()))
                .collect(Collectors.toSet());
        return rows.stream()
                .map(row -> {
                    TargetKey key = keyOf(row.targetType(), row.targetId());
                    ReportTarget target = targets.get(key);
                    return new Writing(key.type(), key.id(), target.title(), target.preview(), row.at(),
                            target.path(), target.deleted(), hidden.contains(key));
                })
                .toList();
    }

    private ReceivedReports receivedReports(Long userId, List<ReportedTargetRow> rows,
            Map<TargetKey, ReportTarget> targets) {
        ReportCounts counts = adminUserRepository.reportCounts(userId);
        List<ReportedTarget> recent = rows.stream()
                .map(row -> {
                    TargetKey key = keyOf(row.targetType(), row.targetId());
                    ReportTarget target = targets.get(key);
                    return new ReportedTarget(key.type(), key.id(), target.title(), target.preview(), target.path(),
                            target.deleted(), reportedStatus(row), row.reportCount(), row.lastReportedAt());
                })
                .toList();
        return new ReceivedReports(counts.received(), counts.hidden(), counts.dismissed(), recent);
    }

    private static ReportedTargetStatus reportedStatus(ReportedTargetRow row) {
        if (row.receivedCount() > 0) {
            return ReportedTargetStatus.RECEIVED;
        }
        return row.hidden() ? ReportedTargetStatus.HIDDEN : ReportedTargetStatus.DISMISSED;
    }

    private static TargetKey keyOf(String targetType, long targetId) {
        return new TargetKey(ReportTargetType.valueOf(targetType), targetId);
    }
}
