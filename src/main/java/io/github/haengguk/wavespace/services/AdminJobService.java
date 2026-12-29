package io.github.haengguk.wavespace.services;

import io.github.haengguk.wavespace.config.AdminJobConfig;
import io.github.haengguk.wavespace.config.CatalogExpandProperties;
import io.github.haengguk.wavespace.config.ConcertSyncProperties;
import io.github.haengguk.wavespace.dto.AdminJobListResponseDto;
import io.github.haengguk.wavespace.dto.AdminJobListResponseDto.External;
import io.github.haengguk.wavespace.dto.AdminJobListResponseDto.Gauge;
import io.github.haengguk.wavespace.dto.AdminJobListResponseDto.JobItem;
import io.github.haengguk.wavespace.dto.AdminJobListResponseDto.Manual;
import io.github.haengguk.wavespace.dto.AdminJobListResponseDto.RecentRun;
import io.github.haengguk.wavespace.dto.AdminJobListResponseDto.RunCounts;
import io.github.haengguk.wavespace.dto.AdminJobListResponseDto.SetlistFm;
import io.github.haengguk.wavespace.dto.AdminJobListResponseDto.UsageDay;
import io.github.haengguk.wavespace.dto.AdminJobRunDto;
import io.github.haengguk.wavespace.dto.AdminJobRunDto.Actor;
import io.github.haengguk.wavespace.dto.AdminJobRunListResponseDto;
import io.github.haengguk.wavespace.dto.AdminJobRunStartResponseDto;
import io.github.haengguk.wavespace.exceptions.BusinessException;
import io.github.haengguk.wavespace.exceptions.ErrorCode;
import io.github.haengguk.wavespace.models.ExternalApi;
import io.github.haengguk.wavespace.models.Job;
import io.github.haengguk.wavespace.models.JobRun;
import io.github.haengguk.wavespace.models.JobRunStatus;
import io.github.haengguk.wavespace.models.User;
import io.github.haengguk.wavespace.repositories.ExternalApiUsageRepository;
import io.github.haengguk.wavespace.repositories.JobGaugeRepository;
import io.github.haengguk.wavespace.repositories.JobGaugeRepository.AlbumReleases;
import io.github.haengguk.wavespace.repositories.JobGaugeRepository.ArtistLookups;
import io.github.haengguk.wavespace.repositories.JobGaugeRepository.CatalogExpansion;
import io.github.haengguk.wavespace.repositories.JobGaugeRepository.ConcertBacklog;
import io.github.haengguk.wavespace.repositories.JobGaugeRepository.DigPool;
import io.github.haengguk.wavespace.repositories.JobGaugeRepository.RunMark;
import io.github.haengguk.wavespace.repositories.JobGaugeRepository.SongCatalog;
import io.github.haengguk.wavespace.repositories.JobGaugeRepository.SongVersions;
import io.github.haengguk.wavespace.repositories.JobGaugeRepository.TasteNeighbors;
import io.github.haengguk.wavespace.repositories.JobGaugeRepository.WeeklyDigs;
import io.github.haengguk.wavespace.repositories.JobRunRepository;
import io.github.haengguk.wavespace.repositories.UserRepository;
import io.github.haengguk.wavespace.services.catalog.MissingArtistFinder;
import io.github.haengguk.wavespace.services.catalog.MissingArtistFinder.Remaining;
import io.github.haengguk.wavespace.services.concert.ConcertSyncService;
import io.github.haengguk.wavespace.services.jobs.JobOutcome;
import io.github.haengguk.wavespace.services.jobs.JobRunHistory;
import io.github.haengguk.wavespace.services.jobs.JobRunRecorder;
import io.github.haengguk.wavespace.services.jobs.JobRunWriter;
import io.github.haengguk.wavespace.services.jobs.JobRunners;
import io.github.haengguk.wavespace.services.jobs.JobSchedules;
import io.github.haengguk.wavespace.services.jobs.JobSchedules.JobSchedule;
import io.github.haengguk.wavespace.services.setlist.SetlistCallGuard;
import org.springframework.beans.factory.annotation.Qualifier;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.core.task.TaskExecutor;
import org.springframework.data.domain.PageRequest;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.Clock;
import java.time.Duration;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.time.format.DateTimeFormatter;
import java.util.Arrays;
import java.util.Collection;
import java.util.List;
import java.util.Map;
import java.util.Objects;
import java.util.Set;
import java.util.concurrent.RejectedExecutionException;
import java.util.concurrent.atomic.AtomicBoolean;
import java.util.stream.Collectors;
import java.util.stream.Stream;

@Service
public class AdminJobService {

    public static final int MAX_RUNS = 50;
    static final int RECENT_RUNS = 20;
    static final int RUN_COUNT_DAYS = 30;
    static final int USAGE_DAYS = 14;
    private static final RunCounts NO_RUNS = new RunCounts(0, 0, 0, 0);

    private static final Set<JobRunStatus> SUCCESS = Set.of(JobRunStatus.SUCCEEDED, JobRunStatus.PARTIAL);
    private static final DateTimeFormatter TIME = DateTimeFormatter.ofPattern("HH:mm");
    private static final String RUNNING_REASON = "실행 중입니다. 끝난 뒤에 다시 실행할 수 있습니다.";
    private static final String MANUAL_BUSY_REASON = "다른 작업을 수동으로 실행하고 있습니다. 끝난 뒤에 실행할 수 있습니다.";
    private static final int STALE_SONG_DAYS = 30;
    private static final int RECENT_RELEASE_DAYS = 28;

    private final AdminGuard adminGuard;
    private final JobRunRepository runRepository;
    private final UserRepository userRepository;
    private final JobGaugeRepository gaugeRepository;
    private final ExternalApiUsageRepository usageRepository;
    private final JobSchedules schedules;
    private final JobRunHistory history;
    private final JobRunWriter writer;
    private final JobRunRecorder recorder;
    private final JobRunners runners;
    private final TaskExecutor executor;
    private final SetlistCallGuard setlistGuard;
    private final ConcertSyncProperties concertProperties;
    private final CatalogExpandProperties expandProperties;
    private final MissingArtistFinder missingArtistFinder;
    private final Clock clock;
    private final Duration cooldown;
    // 수동 실행 스레드가 차 있는지. 실행기 거절보다 먼저 이유 문구로 막기 위한 표시
    private final AtomicBoolean manualBusy = new AtomicBoolean(false);

    public AdminJobService(
            AdminGuard adminGuard,
            JobRunRepository runRepository,
            UserRepository userRepository,
            JobGaugeRepository gaugeRepository,
            ExternalApiUsageRepository usageRepository,
            JobSchedules schedules,
            JobRunHistory history,
            JobRunWriter writer,
            JobRunRecorder recorder,
            JobRunners runners,
            @Qualifier(AdminJobConfig.ADMIN_JOB_EXECUTOR) TaskExecutor executor,
            SetlistCallGuard setlistGuard,
            ConcertSyncProperties concertProperties,
            CatalogExpandProperties expandProperties,
            MissingArtistFinder missingArtistFinder,
            Clock clock,
            @Value("${app.admin.job-cooldown:30m}") Duration cooldown) {
        if (cooldown.isNegative()) {
            throw new IllegalArgumentException("app.admin.job-cooldown은 0 이상이어야 합니다.");
        }
        this.adminGuard = adminGuard;
        this.runRepository = runRepository;
        this.userRepository = userRepository;
        this.gaugeRepository = gaugeRepository;
        this.usageRepository = usageRepository;
        this.schedules = schedules;
        this.history = history;
        this.writer = writer;
        this.recorder = recorder;
        this.runners = runners;
        this.executor = executor;
        this.setlistGuard = setlistGuard;
        this.concertProperties = concertProperties;
        this.expandProperties = expandProperties;
        this.missingArtistFinder = missingArtistFinder;
        this.clock = clock;
        this.cooldown = cooldown;
    }

    @Transactional(readOnly = true)
    public AdminJobListResponseDto list(Long adminId) {
        adminGuard.requireAdmin(adminId);
        LocalDateTime now = LocalDateTime.now(clock);
        List<JobState> states = Arrays.stream(Job.values()).map(job -> state(job, now)).toList();
        Map<Long, String> names = usernames(states.stream()
                .flatMap(state -> Stream.of(state.running(), state.lastRun()))
                .filter(Objects::nonNull)
                .map(JobRun::getTriggeredBy)
                .toList());
        // 작업마다 따로 묻지 않고 전체를 한 번씩 읽어 나눔. 목록은 실행 중에 5초마다 다시 불림
        Map<String, List<RecentRun>> recentRuns = gaugeRepository.recentRunMarks(RECENT_RUNS).stream()
                .collect(Collectors.groupingBy(RunMark::job, Collectors.mapping(
                        mark -> new RecentRun(JobRunStatus.valueOf(mark.status()), mark.seconds()),
                        Collectors.toList())));
        Map<String, RunCounts> runCounts = gaugeRepository.runCountsSince(now.minusDays(RUN_COUNT_DAYS))
                .values().stream()
                .collect(Collectors.toMap(JobGaugeRepository.RunCounts::job,
                        counts -> new RunCounts(counts.succeeded(), counts.partial(), counts.failed(),
                                counts.skipped())));

        List<JobItem> items = states.stream().map(state -> {
            Job job = state.job();
            JobSchedule schedule = schedules.of(job);
            return new JobItem(job, job.label(), job.group(), schedule.label(), schedule.nextRunAt(now),
                    schedule.enabled(), manual(state, now), dto(state.running(), names), dto(state.lastRun(), names),
                    state.lastSuccessAt(), history.consecutiveFailures(job), gauges(job, now),
                    recentRuns.getOrDefault(job.name(), List.of()), runCounts.getOrDefault(job.name(), NO_RUNS));
        }).toList();

        SetlistCallGuard.Usage usage = setlistGuard.snapshot();
        return new AdminJobListResponseDto(items, new External(new SetlistFm(usage.configured(),
                usage.usedToday(), usage.dailyBudget(), usage.pausedUntil(),
                usageDays(now.toLocalDate(), usage.usedToday()))));
    }

    // 오늘 호출 수는 예산을 세는 메모리 값으로 바꿔 게이지와 막대가 같은 수를 보이게 함
    private List<UsageDay> usageDays(LocalDate today, int usedToday) {
        LocalDate from = today.minusDays(USAGE_DAYS - 1);
        Map<LocalDate, ExternalApiUsageRepository.UsageDay> recorded = usageRepository
                .since(ExternalApi.SETLIST_FM, from).stream()
                .collect(Collectors.toMap(ExternalApiUsageRepository.UsageDay::day, day -> day));
        return from.datesUntil(today.plusDays(1)).map(date -> {
            ExternalApiUsageRepository.UsageDay day = recorded.get(date);
            long calls = date.equals(today) ? usedToday : day == null ? 0 : day.calls();
            return new UsageDay(date, calls, day == null ? 0 : day.blocked());
        }).toList();
    }

    @Transactional(readOnly = true)
    public AdminJobRunListResponseDto runs(Long adminId, Job job, int size) {
        adminGuard.requireAdmin(adminId);
        int limit = Math.max(1, Math.min(size, MAX_RUNS));
        List<JobRun> runs = runRepository.findByJobOrderByStartedAtDescIdDesc(job, PageRequest.of(0, limit));
        Map<Long, String> names = usernames(runs.stream().map(JobRun::getTriggeredBy).toList());
        return new AdminJobRunListResponseDto(runs.stream().map(run -> dto(run, names)).toList());
    }

    @Transactional(readOnly = true)
    public AdminJobRunDto run(Long adminId, Long runId) {
        adminGuard.requireAdmin(adminId);
        JobRun run = runRepository.findById(runId)
                .orElseThrow(() -> new BusinessException(ErrorCode.NOT_FOUND, "실행 기록을 찾을 수 없습니다."));
        return dto(run, usernames(run.getTriggeredBy() == null ? List.of() : List.of(run.getTriggeredBy())));
    }

    // 확인과 시작 행 기록 사이에 다른 요청이 끼지 않도록 직렬화. 그 사이 예약이나 다른 서버가 시작한 실행은 시작 행이 거절
    public synchronized AdminJobRunStartResponseDto start(Long adminId, Job job) {
        User admin = adminGuard.requireAdmin(adminId);
        if (!job.manuallyRunnable()) {
            throw new BusinessException(ErrorCode.BAD_REQUEST, "정리 작업은 예약으로만 실행합니다.");
        }
        LocalDateTime now = LocalDateTime.now(clock);
        Manual manual = manual(state(job, now), now);
        if (!manual.allowed()) {
            throw new BusinessException(ErrorCode.CONFLICT, manual.reason());
        }

        Long runId = writer.startManual(admin, job)
                .orElseThrow(() -> new BusinessException(ErrorCode.CONFLICT, RUNNING_REASON));
        manualBusy.set(true);
        try {
            executor.execute(() -> {
                try {
                    recorder.execute(job, runId, runners.body(job));
                } finally {
                    manualBusy.set(false);
                }
            });
        } catch (RejectedExecutionException e) {
            manualBusy.set(false);
            writer.finish(runId, JobOutcome.failed(e));
            throw new BusinessException(ErrorCode.CONFLICT, MANUAL_BUSY_REASON);
        }
        return new AdminJobRunStartResponseDto(runId);
    }

    private record JobState(Job job, JobRun running, JobRun lastRun, LocalDateTime lastSuccessAt,
            LocalDateTime lastStartedAt) {
    }

    private JobState state(Job job, LocalDateTime now) {
        JobRun running = runRepository.findFirstByJobAndStatusOrderByStartedAtDescIdDesc(job, JobRunStatus.RUNNING)
                .orElse(null);
        JobRun lastRun = runRepository.findFirstByJobAndStatusNotOrderByStartedAtDescIdDesc(job,
                JobRunStatus.RUNNING).orElse(null);
        LocalDateTime lastSuccessAt = runRepository.findFirstByJobAndStatusInOrderByStartedAtDescIdDesc(job, SUCCESS)
                .map(run -> run.getFinishedAt() != null ? run.getFinishedAt() : run.getStartedAt())
                .orElse(null);
        // 건너뜀은 외부 호출이 없어 30분 제한에 넣지 않음
        LocalDateTime lastStartedAt = runRepository.findFirstByJobAndStatusNotOrderByStartedAtDescIdDesc(job,
                JobRunStatus.SKIPPED).map(JobRun::getStartedAt).orElse(null);
        return new JobState(job, running, lastRun, lastSuccessAt, lastStartedAt);
    }

    // 막는 순서: 정리 작업 → 이 서버에서 꺼짐 → 실행 중 → 다른 수동 실행 중 → 30분 제한
    private Manual manual(JobState state, LocalDateTime now) {
        Job job = state.job();
        if (!job.manuallyRunnable()) {
            return null;
        }
        JobSchedule schedule = schedules.of(job);
        if (!schedule.enabled()) {
            return new Manual(false, schedule.disabledReason(), null);
        }
        if (state.running() != null) {
            return new Manual(false, RUNNING_REASON, null);
        }
        if (manualBusy.get()) {
            return new Manual(false, MANUAL_BUSY_REASON, null);
        }
        if (state.lastStartedAt() != null) {
            LocalDateTime availableAt = state.lastStartedAt().plus(cooldown);
            if (now.isBefore(availableAt)) {
                return new Manual(false, "%d분 안에 실행한 작업입니다. %s부터 다시 실행할 수 있습니다."
                        .formatted(cooldown.toMinutes(), availableAt.format(TIME)), availableAt);
            }
        }
        return new Manual(true, null, null);
    }

    private List<Gauge> gauges(Job job, LocalDateTime now) {
        LocalDate today = now.toLocalDate();
        return switch (job) {
            case CHART_SYNC -> gaugeRepository.latestChartFetches().stream()
                    .map(fetch -> new Gauge("%s %s 차트".formatted(fetch.country(),
                            "ALBUMS".equals(fetch.chartType()) ? "앨범" : "곡"), fetch.fetchedAt(), "마지막 수집"))
                    .toList();
            case CATALOG_REVALIDATE -> {
                SongCatalog songs = gaugeRepository.songCatalog(now.minusDays(STALE_SONG_DAYS));
                yield List.of(
                        new Gauge("확인한 지 %d일 넘은 곡".formatted(STALE_SONG_DAYS), songs.stale(), null),
                        new Gauge("스토어에서 사라진 곡", songs.unavailable(), "리뷰는 남고 곡 화면에 안내 표시"),
                        new Gauge("내린 곡", songs.removed(), "재검증 대상에서 빠짐"));
            }
            case RELEASE_SYNC -> {
                AlbumReleases albums = gaugeRepository.albumReleases(today.minusDays(RECENT_RELEASE_DAYS));
                yield List.of(
                        new Gauge("최근 4주 발매 앨범", albums.recent(), null),
                        new Gauge("발매일 모르는 앨범", albums.unknownDate(), "발매일 채우기 대상"));
            }
            case ARTIST_IMAGE_SYNC -> {
                ArtistLookups artists = gaugeRepository.artistLookups();
                yield List.of(
                        new Gauge("사진 확인 대기", artists.imagePending(), "아직 한 번도 찾아보지 않은 아티스트"),
                        new Gauge("MBID 없는 아티스트", artists.withoutMusicbrainzId(), null));
            }
            case DIG_POOL_SYNC -> {
                DigPool pool = gaugeRepository.digPool();
                yield List.of(
                        new Gauge("대표곡을 모은 아티스트", pool.artistsFound(), null),
                        new Gauge("디깅 대표곡", pool.tracks(), "아티스트당 최대 10곡"));
            }
            case CATALOG_EXPAND -> {
                CatalogExpansion expansion = gaugeRepository.catalogExpansion();
                Remaining missing = missingArtistFinder.remaining();
                yield List.of(
                        new Gauge("대표곡을 모은 아티스트", expansion.artistsFound(),
                                "상한 %d명".formatted(expandProperties.maxArtists())),
                        new Gauge("판단을 기다리는 후보", expansion.pending(),
                                "국내 %d명".formatted(expansion.pendingDomestic())),
                        new Gauge("먼저 채울 아티스트", missing.total(),
                                "직접 고른 명단 %d명".formatted(missing.picked())),
                        new Gauge("유사 연결 대기", expansion.similarPending(), "MBID를 아는 아티스트"));
            }
            case CONCERT_SYNC -> {
                ConcertBacklog concerts = gaugeRepository.concertBacklog(ConcertSyncService.CURSOR_NAME,
                        today.minusDays(concertProperties.pastDays()));
                yield List.of(
                        new Gauge("KOPIS 기준일", concerts.cursorDate(), null),
                        new Gauge("상세 대기", concerts.detailPending(), null),
                        new Gauge("검수 대기 연결", concerts.suggestedLinks(), "제안 단계라 공연 화면에 아직 보이지 않음"));
            }
            case WEEKLY_DIG -> {
                WeeklyDigs digs = gaugeRepository.weeklyDigs(WeeklyDigService.weekStartOf(today));
                yield List.of(new Gauge("이번 주 묶음", digs.total(),
                        "배치 %d개 · 탭을 열어 만든 묶음 %d개".formatted(digs.batch(), digs.total() - digs.batch())));
            }
            case TASTE_NEIGHBOR_SYNC -> {
                TasteNeighbors neighbors = gaugeRepository.tasteNeighbors();
                yield List.of(
                        new Gauge("취향 이웃", neighbors.pairs(), "쌍 수. 마지막 계산 기준"),
                        new Gauge("이웃이 있는 회원", neighbors.users(), null));
            }
            case SONG_VERSION_LINK -> {
                SongVersions versions = gaugeRepository.songVersions();
                yield List.of(
                        new Gauge("같은 곡 묶음", versions.groups(), null),
                        new Gauge("묶인 곡", versions.songs(), "평가를 함께 세는 곡"));
            }
            case AVATAR_ORPHAN_CLEANUP -> List.of(
                    new Gauge("사진이 있는 회원", userRepository.countByAvatarKeyIsNotNull(), null));
            case REFRESH_TOKEN_CLEANUP, EMAIL_TOKEN_CLEANUP, STATS_RETENTION -> List.of();
        };
    }

    private Map<Long, String> usernames(Collection<Long> ids) {
        List<Long> present = ids.stream().filter(Objects::nonNull).distinct().toList();
        if (present.isEmpty()) {
            return Map.of();
        }
        return userRepository.findAllById(present).stream()
                .collect(Collectors.toMap(User::getId, User::getUsername, (a, b) -> a));
    }

    private static AdminJobRunDto dto(JobRun run, Map<Long, String> names) {
        if (run == null) {
            return null;
        }
        Actor actor = run.getTriggeredBy() == null ? null
                : new Actor(run.getTriggeredBy(), names.get(run.getTriggeredBy()));
        return new AdminJobRunDto(run.getId(), run.getJob(), run.getTrigger(), actor, run.getStatus(),
                run.getStartedAt(), run.getFinishedAt(), run.getSummary(), run.getResult(), run.getError());
    }
}
