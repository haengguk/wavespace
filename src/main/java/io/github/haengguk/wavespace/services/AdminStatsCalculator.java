package io.github.haengguk.wavespace.services;

import io.github.haengguk.wavespace.config.CacheConfig;
import io.github.haengguk.wavespace.dto.AdminStatsActivityHoursResponseDto;
import io.github.haengguk.wavespace.dto.AdminStatsEngagementResponseDto;
import io.github.haengguk.wavespace.dto.AdminStatsEngagementResponseDto.ActiveMember;
import io.github.haengguk.wavespace.dto.AdminStatsEngagementResponseDto.Funnel;
import io.github.haengguk.wavespace.dto.AdminStatsEngagementResponseDto.KeyCount;
import io.github.haengguk.wavespace.dto.AdminStatsEngagementResponseDto.RatingCount;
import io.github.haengguk.wavespace.dto.AdminStatsEngagementResponseDto.RecentSignup;
import io.github.haengguk.wavespace.dto.AdminStatsOverviewResponseDto;
import io.github.haengguk.wavespace.dto.AdminStatsOverviewResponseDto.Attention;
import io.github.haengguk.wavespace.dto.AdminStatsOverviewResponseDto.Count;
import io.github.haengguk.wavespace.dto.AdminStatsOverviewResponseDto.FailingJob;
import io.github.haengguk.wavespace.dto.AdminStatsOverviewResponseDto.Kpis;
import io.github.haengguk.wavespace.dto.AdminStatsOverviewResponseDto.Members;
import io.github.haengguk.wavespace.dto.AdminStatsOverviewResponseDto.Reports;
import io.github.haengguk.wavespace.dto.AdminStatsOverviewResponseDto.Reviews;
import io.github.haengguk.wavespace.dto.AdminStatsOverviewResponseDto.Visitors;
import io.github.haengguk.wavespace.dto.AdminStatsRangeDto;
import io.github.haengguk.wavespace.dto.AdminStatsReportsResponseDto;
import io.github.haengguk.wavespace.dto.AdminStatsReportsResponseDto.Queue;
import io.github.haengguk.wavespace.dto.AdminStatsReportsResponseDto.ReasonSeries;
import io.github.haengguk.wavespace.dto.AdminStatsRetentionResponseDto;
import io.github.haengguk.wavespace.dto.AdminStatsRetentionResponseDto.Cell;
import io.github.haengguk.wavespace.dto.AdminStatsRetentionResponseDto.Cohort;
import io.github.haengguk.wavespace.dto.AdminStatsShareDto;
import io.github.haengguk.wavespace.dto.AdminStatsTrendsResponseDto;
import io.github.haengguk.wavespace.dto.AdminStatsTrendsResponseDto.Point;
import io.github.haengguk.wavespace.dto.AdminStatsTrendsResponseDto.Series;
import io.github.haengguk.wavespace.dto.AdminStatsTrendsResponseDto.Unit;
import io.github.haengguk.wavespace.models.Job;
import io.github.haengguk.wavespace.models.ReportReason;
import io.github.haengguk.wavespace.models.SignupMethod;
import io.github.haengguk.wavespace.repositories.AdminStatsRepository;
import io.github.haengguk.wavespace.repositories.AdminStatsRepository.CohortReturn;
import io.github.haengguk.wavespace.repositories.AdminStatsRepository.HandledReports;
import io.github.haengguk.wavespace.repositories.AdminStatsRepository.HandlingTime;
import io.github.haengguk.wavespace.repositories.AdminStatsRepository.HourCount;
import io.github.haengguk.wavespace.repositories.AdminStatsRepository.MemberCounts;
import io.github.haengguk.wavespace.repositories.AdminStatsRepository.Source;
import io.github.haengguk.wavespace.repositories.ReportRepository;
import io.github.haengguk.wavespace.services.jobs.JobRunHistory;
import org.springframework.cache.annotation.Cacheable;
import org.springframework.stereotype.Component;

import java.time.Clock;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.time.temporal.ChronoUnit;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.function.Function;
import java.util.stream.IntStream;

// 권한 확인을 마친 뒤의 집계와 캐시. 시각을 받는 *At 메서드는 고정 시각으로 검증하는 테스트 진입점
@Component
public class AdminStatsCalculator {

    static final int TOP_GENRES = 8;
    static final int PEOPLE = 5;
    static final int RETURN_WEEKS = 7;
    static final int DAYS_OF_WEEK = 7;
    static final int HOURS_OF_DAY = 24;
    private static final List<String> REVIEW_TARGETS = List.of("SONG", "ALBUM", "ARTIST");
    // 화면 범주 색 순서. 많이 들어오는 사유부터
    private static final List<ReportReason> REPORT_REASONS = List.of(ReportReason.ABUSE, ReportReason.SPAM,
            ReportReason.COPYRIGHT, ReportReason.PRIVACY, ReportReason.OTHER);

    private final AdminStatsRepository statsRepository;
    private final ReportRepository reportRepository;
    private final JobRunHistory jobRunHistory;
    private final Clock clock;

    public AdminStatsCalculator(AdminStatsRepository statsRepository, ReportRepository reportRepository,
            JobRunHistory jobRunHistory, Clock clock) {
        this.statsRepository = statsRepository;
        this.reportRepository = reportRepository;
        this.jobRunHistory = jobRunHistory;
        this.clock = clock;
    }

    @Cacheable(cacheNames = CacheConfig.ADMIN_STATS, key = "'overview:' + #days")
    public AdminStatsOverviewResponseDto overview(int days) {
        return overviewAt(days, LocalDateTime.now(clock));
    }

    @Cacheable(cacheNames = CacheConfig.ADMIN_STATS, key = "'trends:' + #days")
    public AdminStatsTrendsResponseDto trends(int days) {
        return trendsAt(days, LocalDateTime.now(clock));
    }

    @Cacheable(cacheNames = CacheConfig.ADMIN_STATS, key = "'engagement:' + #days")
    public AdminStatsEngagementResponseDto engagement(int days) {
        return engagementAt(days, LocalDateTime.now(clock));
    }

    @Cacheable(cacheNames = CacheConfig.ADMIN_STATS, key = "'activity-hours:' + #days")
    public AdminStatsActivityHoursResponseDto activityHours(int days) {
        return activityHoursAt(days, LocalDateTime.now(clock));
    }

    // 신고 탭은 처리하는 화면이라 처리 직후 숫자가 바로 바뀌어야 해서 캐시하지 않음. 신고 테이블만 읽어 가벼움
    public AdminStatsReportsResponseDto reports(int days) {
        return reportsAt(days, LocalDateTime.now(clock));
    }

    @Cacheable(cacheNames = CacheConfig.ADMIN_STATS, key = "'retention:' + #weeks")
    public AdminStatsRetentionResponseDto retention(int weeks) {
        return retentionAt(weeks, LocalDateTime.now(clock));
    }

    AdminStatsOverviewResponseDto overviewAt(int days, LocalDateTime now) {
        AdminStatsPeriod period = AdminStatsPeriod.endingOn(now.toLocalDate(), days);
        AdminStatsPeriod previous = period.previous();
        LocalDate visitsSince = statsRepository.firstVisitDate();

        MemberCounts members = statsRepository.memberCounts(now, period.start(), period.end());
        Kpis kpis = new Kpis(
                count(Source.SIGNUPS, period, previous),
                visitors(period, previous, visitsSince),
                new Reviews(statsRepository.count(Source.REVIEWS, period.start(), period.end()),
                        statsRepository.count(Source.REVIEWS, previous.start(), previous.end()),
                        statsRepository.countReviewsWithText(period.start(), period.end())),
                count(Source.POSTS, period, previous),
                count(Source.COMMENTS, period, previous));

        HandlingTime handling = statsRepository.reportHandlingTime(period.start(), period.end());
        Long medianMinutes = handling.medianSeconds() == null ? null
                : Math.round(handling.medianSeconds() / 60);
        Reports reports = new Reports(statsRepository.countReportsReceived(period.start(), period.end()),
                handling.handledTargets(), medianMinutes);
        Attention attention = new Attention(reportRepository.countReceivedGroups(),
                statsRepository.oldestPendingReportAt(), failingJobs());

        return new AdminStatsOverviewResponseDto(generatedAt(now), range(period), visitsSince,
                new Members(members.total(), members.suspended(), members.withdrawnInRange()), kpis, reports,
                attention);
    }

    // 마지막 결정적 실행(건너뜀 제외)이 실패인 작업만
    private List<FailingJob> failingJobs() {
        List<FailingJob> failing = new ArrayList<>();
        for (Job job : Job.values()) {
            int failures = jobRunHistory.consecutiveFailures(job);
            if (failures > 0) {
                failing.add(new FailingJob(job.name(), failures));
            }
        }
        return failing;
    }

    AdminStatsTrendsResponseDto trendsAt(int days, LocalDateTime now) {
        AdminStatsPeriod period = AdminStatsPeriod.endingOn(now.toLocalDate(), days);
        boolean weekly = period.weekly();
        List<LocalDate> buckets = buckets(period);
        LocalDate visitsSince = statsRepository.firstVisitDate();

        Function<Source, List<Point>> series = source -> fill(buckets,
                statsRepository.countByBucket(source, period.start(), period.end(), weekly));
        Map<LocalDate, Long> visitorCounts = statsRepository.countVisitorsByBucket(period.from(), period.to(), weekly);
        List<Point> visitors = buckets.stream()
                .map(bucket -> {
                    LocalDate bucketEnd = weekly ? bucket.plusDays(6) : bucket;
                    boolean recorded = visitsSince != null && !bucketEnd.isBefore(visitsSince);
                    return new Point(bucket, recorded ? visitorCounts.getOrDefault(bucket, 0L) : null);
                })
                .toList();

        Series all = new Series(series.apply(Source.SIGNUPS), visitors, series.apply(Source.REVIEWS),
                series.apply(Source.POSTS), series.apply(Source.COMMENTS), series.apply(Source.LISTS),
                series.apply(Source.LISTENS), series.apply(Source.FOLLOWS));
        return new AdminStatsTrendsResponseDto(generatedAt(now), range(period), weekly ? Unit.WEEK : Unit.DAY,
                visitsSince, all);
    }

    AdminStatsEngagementResponseDto engagementAt(int days, LocalDateTime now) {
        AdminStatsPeriod period = AdminStatsPeriod.endingOn(now.toLocalDate(), days);
        LocalDate visitsSince = statsRepository.firstVisitDate();

        Map<String, Long> targetCounts = statsRepository.countReviewTargets(period.start(), period.end());
        List<KeyCount> reviewTargets = REVIEW_TARGETS.stream()
                .map(key -> new KeyCount(key, targetCounts.getOrDefault(key, 0L)))
                .toList();
        Map<Integer, Long> halves = statsRepository.countRatingHalves(period.start(), period.end());
        List<RatingCount> ratings = IntStream.rangeClosed(1, 10)
                .mapToObj(half -> new RatingCount(half, halves.getOrDefault(half, 0L)))
                .toList();
        Map<String, Long> methodCounts = statsRepository.countSignupMethods();
        List<KeyCount> signupMethods = Arrays.stream(SignupMethod.values())
                .map(method -> new KeyCount(method.name(), methodCounts.getOrDefault(method.name(), 0L)))
                .toList();
        List<KeyCount> genres = statsRepository.topPreferredGenres(TOP_GENRES).entrySet().stream()
                .map(entry -> new KeyCount(entry.getKey(), entry.getValue()))
                .toList();

        AdminStatsRepository.Funnel counted = statsRepository.funnel(period.start(), period.end(), period.to(),
                visitsSince);
        Funnel funnel = new Funnel(counted.signups(), counted.verified(), counted.onboarded(), counted.rated(),
                counted.followed(), counted.returnEligible(), counted.returned());

        List<ActiveMember> active = statsRepository.mostActiveMembers(period.start(), period.end(), PEOPLE).stream()
                .map(member -> new ActiveMember(member.id(), member.username(), member.avatarKey(),
                        member.activityCount()))
                .toList();
        List<RecentSignup> recent = statsRepository.recentSignups(PEOPLE).stream()
                .map(signup -> new RecentSignup(signup.id(), signup.username(), signup.avatarKey(),
                        signup.createdAt(), signup.signupMethod()))
                .toList();

        return new AdminStatsEngagementResponseDto(generatedAt(now), range(period), reviewTargets, ratings,
                signupMethods, genres, funnel, active, recent);
    }

    AdminStatsReportsResponseDto reportsAt(int days, LocalDateTime now) {
        AdminStatsPeriod period = AdminStatsPeriod.endingOn(now.toLocalDate(), days);
        AdminStatsPeriod previous = period.previous();
        boolean weekly = period.weekly();
        List<LocalDate> buckets = buckets(period);

        long received = statsRepository.countReportsReceived(period.start(), period.end());
        Count receivedCount = new Count(received, statsRepository.countReportsReceived(previous.start(), previous.end()));
        HandlingTime handling = statsRepository.reportHandlingTime(period.start(), period.end());
        Long medianMinutes = handling.medianSeconds() == null ? null : Math.round(handling.medianSeconds() / 60);
        HandledReports handled = statsRepository.countReportsHandled(period.start(), period.end());
        Queue queue = new Queue(statsRepository.countPendingReportsAt(period.start()), received, handled.hidden(),
                handled.dismissed(), statsRepository.countPendingReportsAt(period.end()));

        Map<String, Map<LocalDate, Long>> byReason = statsRepository.countReportsByReasonBucket(period.start(),
                period.end(), weekly);
        List<ReasonSeries> reasons = REPORT_REASONS.stream()
                .map(reason -> new ReasonSeries(reason.name(), fill(buckets, byReason.getOrDefault(reason.name(),
                        Map.of()))))
                .toList();

        return new AdminStatsReportsResponseDto(generatedAt(now), range(period), weekly ? Unit.WEEK : Unit.DAY,
                reportRepository.countReceivedGroups(), statsRepository.oldestPendingReportAt(), receivedCount,
                handling.handledTargets(), medianMinutes,
                AdminStatsShareDto.of(handling.withinDay(), handling.handledTargets()), queue, reasons);
    }

    AdminStatsActivityHoursResponseDto activityHoursAt(int days, LocalDateTime now) {
        AdminStatsPeriod period = AdminStatsPeriod.endingOn(now.toLocalDate(), days);
        long[][] grid = new long[DAYS_OF_WEEK][HOURS_OF_DAY];
        long total = 0;
        for (HourCount row : statsRepository.countActivityByWeekdayHour(period.start(), period.end())) {
            grid[row.isoDayOfWeek() - 1][row.hour()] = row.count();
            total += row.count();
        }
        List<List<Long>> cells = Arrays.stream(grid)
                .map(hours -> Arrays.stream(hours).boxed().toList())
                .toList();
        return new AdminStatsActivityHoursResponseDto(generatedAt(now), range(period), cells, total);
    }

    AdminStatsRetentionResponseDto retentionAt(int weeks, LocalDateTime now) {
        LocalDate currentWeek = AdminStatsPeriod.weekStart(now.toLocalDate());
        LocalDate firstWeek = currentWeek.minusWeeks(weeks - 1L);
        LocalDate visitsSince = statsRepository.firstVisitDate();

        Map<LocalDate, Long> sizes = statsRepository.countSignupsByWeek(firstWeek);
        Map<LocalDate, Map<Integer, Long>> returned = new HashMap<>();
        for (CohortReturn row : statsRepository.cohortReturns(firstWeek)) {
            returned.computeIfAbsent(row.cohort(), week -> new HashMap<>()).put(row.k(), row.returned());
        }

        List<Cohort> cohorts = new ArrayList<>();
        for (LocalDate week = firstWeek; !week.isAfter(currentWeek); week = week.plusWeeks(1)) {
            long size = sizes.getOrDefault(week, 0L);
            Map<Integer, Long> byK = returned.getOrDefault(week, Map.of());
            List<Cell> cells = new ArrayList<>();
            for (int k = 1; k <= RETURN_WEEKS; k++) {
                LocalDate kWeek = week.plusWeeks(k);
                if (kWeek.isAfter(currentWeek)) {
                    break;
                }
                // 기록이 시작되기 전에 끝난 주는 0이 아니라 모르는 값이라 셀을 뺌
                if (visitsSince == null || kWeek.plusDays(6).isBefore(visitsSince)) {
                    continue;
                }
                long count = byK.getOrDefault(k, 0L);
                cells.add(new Cell(k, count, AdminStatsShareDto.ratioOf(count, size)));
            }
            cohorts.add(new Cohort(week, size, cells));
        }
        return new AdminStatsRetentionResponseDto(generatedAt(now), weeks, visitsSince, cohorts);
    }

    private Count count(Source source, AdminStatsPeriod period, AdminStatsPeriod previous) {
        return new Count(statsRepository.count(source, period.start(), period.end()),
                statsRepository.count(source, previous.start(), previous.end()));
    }

    private Visitors visitors(AdminStatsPeriod period, AdminStatsPeriod previous, LocalDate visitsSince) {
        long value = statsRepository.countVisitors(period.from(), period.to());
        // 비교 기간을 기록이 다 덮지 못하면 비교하지 않음
        Long previousValue = visitsSince != null && !visitsSince.isAfter(previous.from())
                ? statsRepository.countVisitors(previous.from(), previous.to()) : null;

        Double dailyAverage = null;
        if (visitsSince != null && !visitsSince.isAfter(period.to())) {
            LocalDate coveredFrom = visitsSince.isAfter(period.from()) ? visitsSince : period.from();
            long coveredDays = ChronoUnit.DAYS.between(coveredFrom, period.to()) + 1;
            double average = (double) statsRepository.countVisitRows(coveredFrom, period.to()) / coveredDays;
            dailyAverage = Math.round(average * 10) / 10.0;
        }
        Double stickiness = dailyAverage == null ? null : AdminStatsShareDto.ratioOf(dailyAverage, value);
        return new Visitors(value, previousValue, dailyAverage, stickiness);
    }

    // 디깅 탭 계산기도 같은 버킷·기간 표기를 씀
    static List<LocalDate> buckets(AdminStatsPeriod period) {
        List<LocalDate> buckets = new ArrayList<>();
        if (period.weekly()) {
            LocalDate last = AdminStatsPeriod.weekStart(period.to());
            for (LocalDate week = AdminStatsPeriod.weekStart(period.from()); !week.isAfter(last);
                    week = week.plusWeeks(1)) {
                buckets.add(week);
            }
            return buckets;
        }
        for (LocalDate day = period.from(); !day.isAfter(period.to()); day = day.plusDays(1)) {
            buckets.add(day);
        }
        return buckets;
    }

    static List<Point> fill(List<LocalDate> buckets, Map<LocalDate, Long> counts) {
        return buckets.stream().map(bucket -> new Point(bucket, counts.getOrDefault(bucket, 0L))).toList();
    }

    static AdminStatsRangeDto range(AdminStatsPeriod period) {
        return new AdminStatsRangeDto(period.days(), period.from(), period.to(), period.previous().from());
    }

    static LocalDateTime generatedAt(LocalDateTime now) {
        return now.truncatedTo(ChronoUnit.SECONDS);
    }
}
