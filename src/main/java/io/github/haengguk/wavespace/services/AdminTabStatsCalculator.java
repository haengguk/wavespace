package io.github.haengguk.wavespace.services;

import io.github.haengguk.wavespace.config.CacheConfig;
import io.github.haengguk.wavespace.dto.AdminStatsAuditResponseDto;
import io.github.haengguk.wavespace.dto.AdminStatsAuditResponseDto.ActionSeries;
import io.github.haengguk.wavespace.dto.AdminStatsCatalogResponseDto;
import io.github.haengguk.wavespace.dto.AdminStatsCatalogResponseDto.ChartFetch;
import io.github.haengguk.wavespace.dto.AdminStatsContentResponseDto;
import io.github.haengguk.wavespace.dto.AdminStatsContentResponseDto.Rating;
import io.github.haengguk.wavespace.dto.AdminStatsContentResponseDto.RatingPoint;
import io.github.haengguk.wavespace.dto.AdminStatsOverviewResponseDto.Count;
import io.github.haengguk.wavespace.dto.AdminStatsShareDto;
import io.github.haengguk.wavespace.dto.AdminStatsTrendsResponseDto.Unit;
import io.github.haengguk.wavespace.models.AdminAuditAction;
import io.github.haengguk.wavespace.repositories.AdminAuditStatsRepository;
import io.github.haengguk.wavespace.repositories.AdminAuditStatsRepository.Totals;
import io.github.haengguk.wavespace.repositories.AdminCatalogStatsRepository;
import io.github.haengguk.wavespace.repositories.AdminContentStatsRepository;
import io.github.haengguk.wavespace.repositories.AdminContentStatsRepository.ListVisibility;
import io.github.haengguk.wavespace.repositories.AdminContentStatsRepository.RatingAverage;
import io.github.haengguk.wavespace.repositories.AdminStatsRepository;
import io.github.haengguk.wavespace.repositories.AdminStatsRepository.Source;
import io.github.haengguk.wavespace.repositories.JobGaugeRepository;
import org.springframework.cache.annotation.Cacheable;
import org.springframework.stereotype.Service;

import java.time.Clock;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.util.Arrays;
import java.util.List;
import java.util.Map;

// 콘텐츠·카탈로그 탭과 관리 기록 요약. 권한·기간 확인은 AdminStatsService에서
@Service
public class AdminTabStatsCalculator {

    private final AdminContentStatsRepository contentRepository;
    private final AdminCatalogStatsRepository catalogRepository;
    private final AdminAuditStatsRepository auditRepository;
    private final AdminStatsRepository statsRepository;
    private final JobGaugeRepository gaugeRepository;
    private final Clock clock;

    public AdminTabStatsCalculator(AdminContentStatsRepository contentRepository,
            AdminCatalogStatsRepository catalogRepository, AdminAuditStatsRepository auditRepository,
            AdminStatsRepository statsRepository, JobGaugeRepository gaugeRepository, Clock clock) {
        this.contentRepository = contentRepository;
        this.catalogRepository = catalogRepository;
        this.auditRepository = auditRepository;
        this.statsRepository = statsRepository;
        this.gaugeRepository = gaugeRepository;
        this.clock = clock;
    }

    @Cacheable(cacheNames = CacheConfig.ADMIN_STATS, key = "'content:' + #days")
    public AdminStatsContentResponseDto content(int days) {
        return contentAt(days, LocalDateTime.now(clock));
    }

    @Cacheable(cacheNames = CacheConfig.ADMIN_STATS, key = "'catalog:' + #days")
    public AdminStatsCatalogResponseDto catalog(int days) {
        return catalogAt(days, LocalDateTime.now(clock));
    }

    @Cacheable(cacheNames = CacheConfig.ADMIN_STATS, key = "'audit:' + #days")
    public AdminStatsAuditResponseDto audit(int days) {
        return auditAt(days, LocalDateTime.now(clock));
    }

    AdminStatsContentResponseDto contentAt(int days, LocalDateTime now) {
        AdminStatsPeriod period = AdminStatsPeriod.endingOn(now.toLocalDate(), days);
        AdminStatsPeriod previous = period.previous();
        boolean weekly = period.weekly();
        List<LocalDate> buckets = AdminStatsCalculator.buckets(period);

        AdminStatsShareDto textReviews = AdminStatsShareDto.of(
                statsRepository.countReviewsWithText(period.start(), period.end()),
                statsRepository.count(Source.REVIEWS, period.start(), period.end()));
        RatingAverage current = contentRepository.ratingAverage(period.start(), period.end());
        RatingAverage before = contentRepository.ratingAverage(previous.start(), previous.end());
        RatingAverage overall = contentRepository.ratingAverage(null, null);
        Rating rating = new Rating(current.average(), before.average(), current.rated(), overall.average());

        Map<LocalDate, RatingPoint> ratings = contentRepository.ratingByBucket(period.start(), period.end(), weekly);
        List<RatingPoint> ratingTrend = buckets.stream()
                .map(bucket -> ratings.getOrDefault(bucket, new RatingPoint(bucket, null, 0)))
                .toList();

        Count likes = new Count(contentRepository.countReviewLikes(period.start(), period.end()),
                contentRepository.countReviewLikes(previous.start(), previous.end()));
        ListVisibility lists = contentRepository.listVisibility();

        return new AdminStatsContentResponseDto(AdminStatsCalculator.generatedAt(now),
                AdminStatsCalculator.range(period), weekly ? Unit.WEEK : Unit.DAY, textReviews, rating, likes,
                AdminStatsShareDto.of(lists.publicLists(), lists.lists()),
                contentRepository.hidden(period.start(), period.end()), ratingTrend,
                AdminStatsCalculator.fill(buckets,
                        contentRepository.countReviewLikesByBucket(period.start(), period.end(), weekly)),
                contentRepository.reviewFlow(period.start(), period.end()));
    }

    AdminStatsCatalogResponseDto catalogAt(int days, LocalDateTime now) {
        AdminStatsPeriod period = AdminStatsPeriod.endingOn(now.toLocalDate(), days);
        AdminStatsPeriod previous = period.previous();
        boolean weekly = period.weekly();
        List<ChartFetch> fetches = gaugeRepository.latestChartFetches().stream()
                .map(fetch -> new ChartFetch(fetch.country(), fetch.chartType(), fetch.fetchedAt()))
                .toList();
        return new AdminStatsCatalogResponseDto(AdminStatsCalculator.generatedAt(now),
                AdminStatsCalculator.range(period), weekly ? Unit.WEEK : Unit.DAY,
                catalogRepository.songStatuses(), catalogRepository.albumStatuses(),
                new Count(catalogRepository.countAlbumsAdded(period.start(), period.end()),
                        catalogRepository.countAlbumsAdded(previous.start(), previous.end())),
                AdminStatsCalculator.fill(AdminStatsCalculator.buckets(period),
                        catalogRepository.countAlbumsAddedByBucket(period.start(), period.end(), weekly)),
                fetches, catalogRepository.concerts());
    }

    AdminStatsAuditResponseDto auditAt(int days, LocalDateTime now) {
        AdminStatsPeriod period = AdminStatsPeriod.endingOn(now.toLocalDate(), days);
        AdminStatsPeriod previous = period.previous();
        boolean weekly = period.weekly();
        List<LocalDate> buckets = AdminStatsCalculator.buckets(period);
        Totals current = auditRepository.totals(period.start(), period.end());
        Totals before = auditRepository.totals(previous.start(), previous.end());
        Map<String, Map<LocalDate, Long>> byAction = auditRepository.countByActionBucket(period.start(), period.end(),
                weekly);
        List<ActionSeries> actions = Arrays.stream(AdminAuditAction.values())
                .map(action -> new ActionSeries(action,
                        AdminStatsCalculator.fill(buckets, byAction.getOrDefault(action.name(), Map.of()))))
                .toList();
        return new AdminStatsAuditResponseDto(AdminStatsCalculator.generatedAt(now),
                AdminStatsCalculator.range(period), weekly ? Unit.WEEK : Unit.DAY,
                new Count(current.total(), before.total()), new Count(current.suspensions(), before.suspensions()),
                new Count(current.sessionRevokes(), before.sessionRevokes()), actions);
    }
}
