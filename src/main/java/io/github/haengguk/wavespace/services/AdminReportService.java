package io.github.haengguk.wavespace.services;

import io.github.haengguk.wavespace.dto.AdminContentHideRequestDto;
import io.github.haengguk.wavespace.dto.AdminReportActionRequestDto;
import io.github.haengguk.wavespace.dto.AdminReportActionResponseDto;
import io.github.haengguk.wavespace.dto.AdminReportGroupResponseDto;
import io.github.haengguk.wavespace.dto.AdminReportGroupResponseDto.Author;
import io.github.haengguk.wavespace.dto.AdminReportGroupResponseDto.Handling;
import io.github.haengguk.wavespace.dto.AdminReportGroupResponseDto.Item;
import io.github.haengguk.wavespace.dto.AdminReportGroupResponseDto.Target;
import io.github.haengguk.wavespace.dto.AdminReportGroupResponseDto.UserRef;
import io.github.haengguk.wavespace.dto.AdminReportPageResponseDto;
import io.github.haengguk.wavespace.dto.AdminReportQueue;
import io.github.haengguk.wavespace.dto.AdminSummaryResponseDto;
import io.github.haengguk.wavespace.exceptions.BusinessException;
import io.github.haengguk.wavespace.exceptions.ErrorCode;
import io.github.haengguk.wavespace.models.AdminAuditAction;
import io.github.haengguk.wavespace.models.AdminAuditTargetType;
import io.github.haengguk.wavespace.models.Report;
import io.github.haengguk.wavespace.models.ReportAction;
import io.github.haengguk.wavespace.models.ReportReason;
import io.github.haengguk.wavespace.models.ReportStatus;
import io.github.haengguk.wavespace.models.ReportTargetType;
import io.github.haengguk.wavespace.models.User;
import io.github.haengguk.wavespace.repositories.ReportGroupKey;
import io.github.haengguk.wavespace.repositories.ReportRepository;
import io.github.haengguk.wavespace.repositories.UserRepository;
import io.github.haengguk.wavespace.services.ReportTargetLoader.TargetKey;
import io.github.haengguk.wavespace.services.UserSuspensionService.ViaReport;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Pageable;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.Clock;
import java.time.LocalDateTime;
import java.time.temporal.ChronoUnit;
import java.util.Collection;
import java.util.EnumMap;
import java.util.HashSet;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.function.Function;
import java.util.stream.Collectors;

@Service
@Transactional(readOnly = true)
public class AdminReportService {

    private static final int MAX_PAGE_SIZE = 50;
    private static final int AUDIT_PREVIEW_LENGTH = 100;

    private final ReportRepository reportRepository;
    private final UserRepository userRepository;
    private final ReportTargetLoader targetLoader;
    private final AdminGuard adminGuard;
    private final UserSuspensionService suspensionService;
    private final ReviewService reviewService;
    private final PostService postService;
    private final PostCommentService postCommentService;
    private final MusicListService musicListService;
    private final MusicListCommentService musicListCommentService;
    private final ReviewCommentService reviewCommentService;
    private final AdminAuditLogger auditLogger;
    private final Clock clock;

    public AdminReportService(
            ReportRepository reportRepository,
            UserRepository userRepository,
            ReportTargetLoader targetLoader,
            AdminGuard adminGuard,
            UserSuspensionService suspensionService,
            ReviewService reviewService,
            PostService postService,
            PostCommentService postCommentService,
            MusicListService musicListService,
            MusicListCommentService musicListCommentService,
            ReviewCommentService reviewCommentService,
            AdminAuditLogger auditLogger,
            Clock clock) {
        this.reportRepository = reportRepository;
        this.userRepository = userRepository;
        this.targetLoader = targetLoader;
        this.adminGuard = adminGuard;
        this.suspensionService = suspensionService;
        this.reviewService = reviewService;
        this.postService = postService;
        this.postCommentService = postCommentService;
        this.musicListService = musicListService;
        this.musicListCommentService = musicListCommentService;
        this.reviewCommentService = reviewCommentService;
        this.auditLogger = auditLogger;
        this.clock = clock;
    }

    public AdminSummaryResponseDto summary(Long adminId) {
        adminGuard.requireAdmin(adminId);
        return new AdminSummaryResponseDto(reportRepository.countReceivedGroups());
    }

    // 묶음 키 → 상세 신고 → 사용자 → 유형별 대상 순으로 페이지 크기와 무관한 횟수만 조회
    public AdminReportPageResponseDto list(Long adminId, AdminReportQueue queue, int page, int size) {
        adminGuard.requireAdmin(adminId);
        Pageable pageable = PageRequest.of(Math.max(page, 0), Math.min(Math.max(size, 1), MAX_PAGE_SIZE));
        boolean received = queue == AdminReportQueue.RECEIVED;

        List<ReportGroupKey> groups = received
                ? reportRepository.findGroupsByStatus(ReportStatus.RECEIVED, pageable)
                : reportRepository.findHandledGroups(pageable);
        long total = received ? reportRepository.countReceivedGroups() : reportRepository.countHandledGroups();
        if (groups.isEmpty()) {
            return page(List.of(), pageable, total);
        }

        Set<Long> targetIds = groups.stream().map(ReportGroupKey::targetId).collect(Collectors.toSet());
        List<Report> reports = received
                ? reportRepository.findByStatusAndTargets(ReportStatus.RECEIVED,
                        groups.stream().map(ReportGroupKey::targetType).collect(Collectors.toSet()), targetIds)
                : reportRepository.findHandledByTargets(
                        groups.stream().map(ReportGroupKey::at).collect(Collectors.toSet()), targetIds);

        // 목록 조회는 타입·id를 각각 IN으로 거르므로 정확한 묶음 키로 다시 나눔
        Map<ReportGroupKey, List<Report>> reportsByGroup = reports.stream()
                .collect(Collectors.groupingBy(report -> matchKey(report, received)));
        Map<Long, User> users = loadUsers(reports);
        Map<TargetKey, ReportTarget> targets = targetLoader.loadAll(ReportTargetLoader.group(
                groups.stream().map(group -> new TargetKey(group.targetType(), group.targetId())).toList()));

        List<AdminReportGroupResponseDto> items = groups.stream()
                .map(group -> toGroup(group, reportsByGroup.getOrDefault(matchKey(group, received), List.of()),
                        targets.get(new TargetKey(group.targetType(), group.targetId())), users, received))
                .toList();
        return page(items, pageable, total);
    }

    // 숨기기·신고 일괄 처리·작성자 정지를 한 트랜잭션으로. 어느 단계든 실패하면 전부 되돌림
    @Transactional
    public AdminReportActionResponseDto act(Long adminId, AdminReportActionRequestDto request) {
        User admin = adminGuard.requireAdmin(adminId);
        ReportTargetType type = request.targetType();
        Long targetId = request.targetId();
        ReportTarget target = targetLoader.load(type, targetId);

        if (request.action() == ReportAction.HIDE && target.deleted()) {
            throw new BusinessException(ErrorCode.CONFLICT, "이미 삭제된 콘텐츠는 기각만 할 수 있습니다.");
        }
        if (request.suspend() != null && target.author() == null) {
            throw new BusinessException(ErrorCode.NOT_FOUND, "정지할 작성자를 찾을 수 없습니다.");
        }

        ReportStatus status = request.action() == ReportAction.HIDE ? ReportStatus.RESOLVED : ReportStatus.DISMISSED;
        LocalDateTime handledAt = LocalDateTime.now(clock).truncatedTo(ChronoUnit.MICROS);
        int handled = reportRepository.handleReceived(type, targetId, ReportStatus.RECEIVED, status,
                request.action(), admin.getId(), handledAt, normalize(request.note()));
        // 접수 신고가 있는 대상만 숨길 수 있게 신고 처리를 먼저 확정
        if (handled == 0) {
            throw new BusinessException(ErrorCode.CONFLICT, "처리할 접수 신고가 없습니다.");
        }

        if (request.action() == ReportAction.HIDE) {
            hide(type, targetId);
        }
        auditLogger.record(admin, AdminAuditAction.of(request.action()), AdminAuditTargetType.of(type), targetId,
                target.author() == null ? null : target.author().getId(), normalize(request.note()),
                auditDetails(type, targetId, handledAt, handled, target));

        LocalDateTime suspendedUntil = null;
        if (request.suspend() != null) {
            suspendedUntil = suspensionService.suspendBy(admin, target.author().getId(), request.suspend(),
                    new ViaReport(type, targetId)).getSuspendedUntil();
        }
        return new AdminReportActionResponseDto(handled, status, suspendedUntil);
    }

    // 신고를 기다리지 않고 바로 숨기기. 이미 접수된 신고는 함께 처리해 대기열에 남지 않게 함
    @Transactional
    public void hideContent(Long adminId, AdminContentHideRequestDto request) {
        User admin = adminGuard.requireAdmin(adminId);
        ReportTargetType type = request.targetType();
        Long targetId = request.targetId();
        ReportTarget target = targetLoader.load(type, targetId);
        if (target.deleted()) {
            throw new BusinessException(ErrorCode.CONFLICT, "이미 삭제된 콘텐츠입니다.");
        }

        String note = normalize(request.note());
        LocalDateTime handledAt = LocalDateTime.now(clock).truncatedTo(ChronoUnit.MICROS);
        int handled = reportRepository.handleReceived(type, targetId, ReportStatus.RECEIVED, ReportStatus.RESOLVED,
                ReportAction.HIDE, admin.getId(), handledAt, note);
        hide(type, targetId);

        Map<String, Object> details = new LinkedHashMap<>();
        if (handled > 0) {
            details.putAll(auditDetails(type, targetId, handledAt, handled, target));
        } else {
            details.put("preview", auditPreview(target.preview()));
        }
        auditLogger.record(admin, handled > 0 ? AdminAuditAction.REPORT_HIDE : AdminAuditAction.CONTENT_HIDE,
                AdminAuditTargetType.of(type), targetId, target.author() == null ? null : target.author().getId(),
                note, details);
    }

    // 이번 처리로 닫힌 신고만 사유별로 셈. 처리 시각이 이 처리의 묶음 키
    private Map<String, Object> auditDetails(ReportTargetType type, Long targetId, LocalDateTime handledAt,
            int handled, ReportTarget target) {
        Map<String, Long> reasons = new LinkedHashMap<>();
        reportRepository.findHandledByTargets(Set.of(handledAt), Set.of(targetId)).stream()
                .filter(report -> report.getTargetType() == type)
                .collect(Collectors.groupingBy(Report::getReason, () -> new EnumMap<>(ReportReason.class),
                        Collectors.counting()))
                .forEach((reason, count) -> reasons.put(reason.name(), count));

        Map<String, Object> details = new LinkedHashMap<>();
        details.put("reportCount", handled);
        details.put("reasons", reasons);
        details.put("preview", auditPreview(target.preview()));
        return details;
    }

    private static String auditPreview(String preview) {
        if (preview == null || preview.length() <= AUDIT_PREVIEW_LENGTH) {
            return preview;
        }
        return preview.substring(0, AUDIT_PREVIEW_LENGTH);
    }

    private void hide(ReportTargetType type, Long targetId) {
        switch (type) {
            case REVIEW -> reviewService.hideReview(targetId);
            case POST -> postService.hidePost(targetId);
            case POST_COMMENT -> postCommentService.hideComment(targetId);
            case LIST -> musicListService.hide(targetId);
            case LIST_COMMENT -> musicListCommentService.hideComment(targetId);
            case REVIEW_COMMENT -> reviewCommentService.hideComment(targetId);
        }
    }

    private AdminReportGroupResponseDto toGroup(ReportGroupKey group, List<Report> reports, ReportTarget target,
            Map<Long, User> users, boolean received) {
        Map<ReportReason, Long> reasons = reports.stream().collect(Collectors.groupingBy(
                Report::getReason, () -> new EnumMap<>(ReportReason.class), Collectors.counting()));
        LocalDateTime firstReportedAt = reports.stream().map(Report::getCreatedAt).min(LocalDateTime::compareTo)
                .orElse(group.at());
        List<Item> items = reports.stream()
                .map(report -> new Item(userRef(users.get(report.getReporterId())), report.getReason(),
                        report.getDetails(), report.getCreatedAt()))
                .toList();

        ReportStatus status = ReportStatus.RECEIVED;
        Handling handling = null;
        if (!received && !reports.isEmpty()) {
            Report first = reports.get(0);
            status = first.getStatus();
            handling = new Handling(userRef(users.get(first.getHandledBy())), first.getHandledAt(), first.getAction(),
                    first.getAdminNote());
        }
        return new AdminReportGroupResponseDto(group.targetType(), group.targetId(), reports.size(), reasons,
                firstReportedAt, status, toTarget(target), items, handling);
    }

    private Target toTarget(ReportTarget target) {
        User author = target.author();
        Author authorDto = author == null ? null
                : new Author(author.getId(), author.getDisplayName(), author.getSuspendedUntil());
        return new Target(target.preview(), target.title(), target.path(), target.deleted(), authorDto);
    }

    private Map<Long, User> loadUsers(Collection<Report> reports) {
        Set<Long> ids = new HashSet<>();
        for (Report report : reports) {
            ids.add(report.getReporterId());
            if (report.getHandledBy() != null) {
                ids.add(report.getHandledBy());
            }
        }
        return userRepository.findAllById(ids).stream()
                .collect(Collectors.toMap(User::getId, Function.identity(), (a, b) -> a, LinkedHashMap::new));
    }

    private static UserRef userRef(User user) {
        return user == null ? null : new UserRef(user.getId(), user.getDisplayName());
    }

    // 접수 묶음은 대상만, 처리 묶음은 대상과 처리 시각이 키
    private static ReportGroupKey matchKey(Report report, boolean received) {
        return new ReportGroupKey(report.getTargetType(), report.getTargetId(),
                received ? null : report.getHandledAt());
    }

    private static ReportGroupKey matchKey(ReportGroupKey group, boolean received) {
        return received ? new ReportGroupKey(group.targetType(), group.targetId(), null) : group;
    }

    private static AdminReportPageResponseDto page(List<AdminReportGroupResponseDto> items, Pageable pageable,
            long total) {
        int totalPages = (int) ((total + pageable.getPageSize() - 1) / pageable.getPageSize());
        return new AdminReportPageResponseDto(items, pageable.getPageNumber(), pageable.getPageSize(), total,
                totalPages);
    }

    private static String normalize(String note) {
        if (note == null) {
            return null;
        }
        String trimmed = note.strip();
        return trimmed.isEmpty() ? null : trimmed;
    }
}
