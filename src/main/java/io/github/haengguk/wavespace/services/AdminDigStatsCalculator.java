package io.github.haengguk.wavespace.services;

import io.github.haengguk.wavespace.config.CacheConfig;
import io.github.haengguk.wavespace.dto.AdminStatsDigResponseDto;
import io.github.haengguk.wavespace.dto.AdminStatsDigResponseDto.Actions;
import io.github.haengguk.wavespace.dto.AdminStatsDigResponseDto.CreatedBy;
import io.github.haengguk.wavespace.dto.AdminStatsDigResponseDto.Funnel;
import io.github.haengguk.wavespace.dto.AdminStatsDigResponseDto.SourceShare;
import io.github.haengguk.wavespace.dto.AdminStatsDigResponseDto.Week;
import io.github.haengguk.wavespace.dto.AdminStatsOverviewResponseDto.Count;
import io.github.haengguk.wavespace.dto.AdminStatsShareDto;
import io.github.haengguk.wavespace.dto.AdminStatsTrendsResponseDto.Unit;
import io.github.haengguk.wavespace.models.DigAction;
import io.github.haengguk.wavespace.models.WeeklyDigCreatedBy;
import io.github.haengguk.wavespace.repositories.AdminDigStatsRepository;
import io.github.haengguk.wavespace.repositories.AdminDigStatsRepository.SourceCount;
import io.github.haengguk.wavespace.repositories.AdminDigStatsRepository.WeekProgress;
import io.github.haengguk.wavespace.repositories.JobGaugeRepository;
import org.springframework.cache.annotation.Cacheable;
import org.springframework.stereotype.Service;

import java.time.Clock;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.util.List;
import java.util.Map;

@Service
public class AdminDigStatsCalculator {

    private final AdminDigStatsRepository repository;
    private final JobGaugeRepository gaugeRepository;
    private final Clock clock;

    public AdminDigStatsCalculator(AdminDigStatsRepository repository, JobGaugeRepository gaugeRepository,
            Clock clock) {
        this.repository = repository;
        this.gaugeRepository = gaugeRepository;
        this.clock = clock;
    }

    @Cacheable(cacheNames = CacheConfig.ADMIN_STATS, key = "'dig:' + #days")
    public AdminStatsDigResponseDto dig(int days) {
        return digAt(days, LocalDateTime.now(clock));
    }

    AdminStatsDigResponseDto digAt(int days, LocalDateTime now) {
        AdminStatsPeriod period = AdminStatsPeriod.endingOn(now.toLocalDate(), days);
        AdminStatsPeriod previous = period.previous();
        boolean weekly = period.weekly();
        List<LocalDate> buckets = AdminStatsCalculator.buckets(period);

        LocalDate thisWeek = AdminStatsPeriod.weekStart(period.to());
        WeekProgress progress = repository.weekProgress(thisWeek);
        Week week = new Week(thisWeek, progress.digs(), progress.items(), progress.judgedItems());

        Map<String, Map<LocalDate, Long>> byAction = repository.countJudgementsByActionBucket(period.start(),
                period.end(), weekly);
        long judgements = byAction.values().stream()
                .flatMap(counts -> counts.values().stream())
                .mapToLong(Long::longValue)
                .sum();
        long saves = byAction.getOrDefault(DigAction.SAVE.name(), Map.of()).values().stream()
                .mapToLong(Long::longValue)
                .sum();
        Actions actions = new Actions(
                AdminStatsCalculator.fill(buckets, byAction.getOrDefault(DigAction.SAVE.name(), Map.of())),
                AdminStatsCalculator.fill(buckets, byAction.getOrDefault(DigAction.SKIP.name(), Map.of())),
                AdminStatsCalculator.fill(buckets, byAction.getOrDefault(DigAction.RATE.name(), Map.of())));

        // 묶음은 주 단위라 기간이 걸친 주 전체(이번 주는 진행 중)
        LocalDate fromWeek = AdminStatsPeriod.weekStart(period.from());
        AdminDigStatsRepository.Funnel counted = repository.funnel(fromWeek, thisWeek);
        Funnel funnel = new Funnel(fromWeek, thisWeek, counted.received(), counted.opened(), counted.judged(),
                counted.saved(), counted.rated());
        Map<String, Long> byCreator = repository.countDigsByCreatedBy(fromWeek, thisWeek);
        CreatedBy createdBy = new CreatedBy(byCreator.getOrDefault(WeeklyDigCreatedBy.BATCH.name(), 0L),
                byCreator.getOrDefault(WeeklyDigCreatedBy.OPEN.name(), 0L),
                byCreator.getOrDefault(WeeklyDigCreatedBy.HOME.name(), 0L));

        List<SourceShare> sources = repository.countJudgementsBySource(period.start(), period.end()).stream()
                .map(SourceCount::toShare)
                .toList();

        return new AdminStatsDigResponseDto(AdminStatsCalculator.generatedAt(now),
                AdminStatsCalculator.range(period), weekly ? Unit.WEEK : Unit.DAY, week,
                new Count(judgements, repository.countJudgements(previous.start(), previous.end())),
                AdminStatsShareDto.of(saves, judgements), gaugeRepository.tasteNeighbors().pairs(), funnel, actions,
                sources, createdBy);
    }
}
