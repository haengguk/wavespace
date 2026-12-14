package io.github.haengguk.wavespace.services;

import io.github.haengguk.wavespace.dto.AdminStatsActivityHoursResponseDto;
import io.github.haengguk.wavespace.dto.AdminStatsEngagementResponseDto;
import io.github.haengguk.wavespace.dto.AdminStatsAuditResponseDto;
import io.github.haengguk.wavespace.dto.AdminStatsCatalogResponseDto;
import io.github.haengguk.wavespace.dto.AdminStatsContentResponseDto;
import io.github.haengguk.wavespace.dto.AdminStatsDigResponseDto;
import io.github.haengguk.wavespace.dto.AdminStatsOverviewResponseDto;
import io.github.haengguk.wavespace.dto.AdminStatsReportsResponseDto;
import io.github.haengguk.wavespace.dto.AdminStatsRetentionResponseDto;
import io.github.haengguk.wavespace.dto.AdminStatsTrendsResponseDto;
import io.github.haengguk.wavespace.exceptions.BusinessException;
import io.github.haengguk.wavespace.exceptions.ErrorCode;
import org.springframework.stereotype.Service;

// 권한·입력 확인은 캐시 앞에서. 캐시된 값이 있어도 관리자가 아니면 403
@Service
public class AdminStatsService {

    static final int MIN_RETENTION_WEEKS = 4;
    static final int MAX_RETENTION_WEEKS = 12;

    private final AdminGuard adminGuard;
    private final AdminStatsCalculator calculator;
    private final AdminDigStatsCalculator digCalculator;
    private final AdminTabStatsCalculator tabCalculator;

    public AdminStatsService(AdminGuard adminGuard, AdminStatsCalculator calculator,
            AdminDigStatsCalculator digCalculator, AdminTabStatsCalculator tabCalculator) {
        this.adminGuard = adminGuard;
        this.calculator = calculator;
        this.digCalculator = digCalculator;
        this.tabCalculator = tabCalculator;
    }

    public AdminStatsOverviewResponseDto overview(Long adminId, int days) {
        adminGuard.requireAdmin(adminId);
        AdminStatsPeriod.validate(days);
        return calculator.overview(days);
    }

    public AdminStatsTrendsResponseDto trends(Long adminId, int days) {
        adminGuard.requireAdmin(adminId);
        AdminStatsPeriod.validate(days);
        return calculator.trends(days);
    }

    public AdminStatsEngagementResponseDto engagement(Long adminId, int days) {
        adminGuard.requireAdmin(adminId);
        AdminStatsPeriod.validate(days);
        return calculator.engagement(days);
    }

    public AdminStatsActivityHoursResponseDto activityHours(Long adminId, int days) {
        adminGuard.requireAdmin(adminId);
        AdminStatsPeriod.validate(days);
        return calculator.activityHours(days);
    }

    public AdminStatsDigResponseDto dig(Long adminId, int days) {
        adminGuard.requireAdmin(adminId);
        AdminStatsPeriod.validate(days);
        return digCalculator.dig(days);
    }

    public AdminStatsContentResponseDto content(Long adminId, int days) {
        adminGuard.requireAdmin(adminId);
        AdminStatsPeriod.validate(days);
        return tabCalculator.content(days);
    }

    public AdminStatsCatalogResponseDto catalog(Long adminId, int days) {
        adminGuard.requireAdmin(adminId);
        AdminStatsPeriod.validate(days);
        return tabCalculator.catalog(days);
    }

    public AdminStatsAuditResponseDto audit(Long adminId, int days) {
        adminGuard.requireAdmin(adminId);
        AdminStatsPeriod.validate(days);
        return tabCalculator.audit(days);
    }

    public AdminStatsReportsResponseDto reports(Long adminId, int days) {
        adminGuard.requireAdmin(adminId);
        AdminStatsPeriod.validate(days);
        return calculator.reports(days);
    }

    public AdminStatsRetentionResponseDto retention(Long adminId, int weeks) {
        adminGuard.requireAdmin(adminId);
        if (weeks < MIN_RETENTION_WEEKS || weeks > MAX_RETENTION_WEEKS) {
            throw new BusinessException(ErrorCode.BAD_REQUEST, "재방문 주 수는 4주에서 12주 사이로 선택해주세요.");
        }
        return calculator.retention(weeks);
    }
}
