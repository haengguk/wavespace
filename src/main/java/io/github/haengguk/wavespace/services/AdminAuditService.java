package io.github.haengguk.wavespace.services;

import io.github.haengguk.wavespace.dto.AdminAuditPageResponseDto;
import io.github.haengguk.wavespace.dto.AdminAuditPageResponseDto.Item;
import io.github.haengguk.wavespace.dto.AdminAuditPageResponseDto.Target;
import io.github.haengguk.wavespace.dto.AdminAuditPageResponseDto.UserRef;
import io.github.haengguk.wavespace.models.AdminAuditAction;
import io.github.haengguk.wavespace.models.AdminAuditLog;
import io.github.haengguk.wavespace.models.AdminAuditTargetType;
import io.github.haengguk.wavespace.models.ReportTargetType;
import io.github.haengguk.wavespace.models.User;
import io.github.haengguk.wavespace.repositories.AdminAuditLogRepository;
import io.github.haengguk.wavespace.repositories.UserRepository;
import io.github.haengguk.wavespace.services.ReportTargetLoader.TargetKey;
import org.springframework.data.domain.PageRequest;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.ArrayList;
import java.util.Collection;
import java.util.HashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.function.Function;
import java.util.stream.Collectors;

// 관리 기록 조회. 한 페이지의 관리자·회원 이름은 한 번에, 콘텐츠 대상은 유형별로 한 번씩 조회
@Service
@Transactional(readOnly = true)
public class AdminAuditService {

    static final int DEFAULT_PAGE_SIZE = 30;
    static final int MAX_PAGE_SIZE = 100;
    static final String JOBS_PATH = "/admin/jobs";

    private final AdminGuard adminGuard;
    private final AdminAuditLogRepository repository;
    private final UserRepository userRepository;
    private final ReportTargetLoader targetLoader;

    public AdminAuditService(AdminGuard adminGuard, AdminAuditLogRepository repository,
            UserRepository userRepository, ReportTargetLoader targetLoader) {
        this.adminGuard = adminGuard;
        this.repository = repository;
        this.userRepository = userRepository;
        this.targetLoader = targetLoader;
    }

    public AdminAuditPageResponseDto page(Long adminId, AdminAuditAction action, Long filterAdminId,
            Long subjectUserId, Long before, int size) {
        adminGuard.requireAdmin(adminId);
        int pageSize = size < 1 ? DEFAULT_PAGE_SIZE : Math.min(size, MAX_PAGE_SIZE);
        // 한 줄 더 읽어 다음 페이지가 있는지 확인
        List<AdminAuditLog> logs = repository.findPage(action, filterAdminId, subjectUserId, before,
                PageRequest.of(0, pageSize + 1));
        boolean hasMore = logs.size() > pageSize;
        List<AdminAuditLog> pageLogs = hasMore ? logs.subList(0, pageSize) : logs;
        Long nextCursor = hasMore ? pageLogs.get(pageSize - 1).getId() : null;

        boolean firstPage = before == null;
        List<Long> adminIds = firstPage ? repository.findDistinctAdminIds() : List.of();
        Map<Long, User> users = users(pageLogs, adminIds);
        List<UserRef> admins = firstPage
                ? adminIds.stream().sorted().map(id -> userRef(id, users)).toList()
                : null;
        return new AdminAuditPageResponseDto(items(pageLogs, users), nextCursor, admins);
    }

    // 회원 상세의 관리 기록. 관리자 확인은 호출한 쪽에서 끝낸 상태
    public List<Item> recentForSubject(Long subjectUserId, int limit) {
        List<AdminAuditLog> logs = repository.findPage(null, null, subjectUserId, null, PageRequest.of(0, limit));
        return items(logs, users(logs, List.of()));
    }

    private Map<Long, User> users(List<AdminAuditLog> logs, Collection<Long> extraIds) {
        Set<Long> ids = new HashSet<>(extraIds);
        for (AdminAuditLog log : logs) {
            ids.add(log.getAdminId());
            if (log.getSubjectUserId() != null) {
                ids.add(log.getSubjectUserId());
            }
            if (log.getTargetType() == AdminAuditTargetType.USER) {
                ids.add(log.getTargetId());
            }
        }
        if (ids.isEmpty()) {
            return Map.of();
        }
        return userRepository.findAllById(ids).stream()
                .collect(Collectors.toMap(User::getId, Function.identity()));
    }

    private List<Item> items(List<AdminAuditLog> logs, Map<Long, User> users) {
        List<TargetKey> contentKeys = new ArrayList<>();
        for (AdminAuditLog log : logs) {
            ReportTargetType contentType = log.getTargetType().reportTargetType();
            if (contentType != null) {
                contentKeys.add(new TargetKey(contentType, log.getTargetId()));
            }
        }
        Map<TargetKey, ReportTarget> contents = contentKeys.isEmpty() ? Map.of()
                : targetLoader.loadAll(ReportTargetLoader.group(contentKeys));

        return logs.stream()
                .map(log -> new Item(
                        log.getId(),
                        log.getCreatedAt(),
                        userRef(log.getAdminId(), users),
                        log.getAction(),
                        target(log, users, contents),
                        log.getSubjectUserId() == null ? null : userRef(log.getSubjectUserId(), users),
                        log.getNote(),
                        log.getDetails()))
                .toList();
    }

    // 경로는 서버가 만듦. 삭제된 대상도 경로를 남기고 화면이 '삭제됨'을 붙임
    private static Target target(AdminAuditLog log, Map<Long, User> users, Map<TargetKey, ReportTarget> contents) {
        AdminAuditTargetType type = log.getTargetType();
        Long id = log.getTargetId();
        return switch (type) {
            case USER -> {
                User user = users.get(id);
                yield new Target(type, id, "/admin/users/" + id, user == null ? null : user.getUsername(),
                        user == null || user.isWithdrawn());
            }
            case JOB_RUN -> {
                Object job = log.getDetails() == null ? null : log.getDetails().get("job");
                yield new Target(type, id, job == null ? JOBS_PATH : JOBS_PATH + "#" + job,
                        job == null ? null : job.toString(), false);
            }
            case ARTIST -> {
                Object name = log.getDetails() == null ? null : log.getDetails().get("artistName");
                yield new Target(type, id, "/admin/artists/" + id, name == null ? null : name.toString(), false);
            }
            default -> {
                ReportTarget content = contents.get(new TargetKey(type.reportTargetType(), id));
                String label = content.title() != null ? content.title() : content.preview();
                yield new Target(type, id, content.path(), label, content.deleted());
            }
        };
    }

    private static UserRef userRef(Long id, Map<Long, User> users) {
        User user = users.get(id);
        return new UserRef(id, user == null ? null : user.getUsername());
    }
}
