package io.github.haengguk.wavespace.services;

import io.github.haengguk.wavespace.config.DigWeeklyProperties;
import io.github.haengguk.wavespace.dto.DigCardDto;
import io.github.haengguk.wavespace.dto.DigSongDto;
import io.github.haengguk.wavespace.dto.PreviewTrackResponseDto;
import io.github.haengguk.wavespace.dto.WeeklyDigItemDto;
import io.github.haengguk.wavespace.dto.WeeklyDigResponseDto;
import io.github.haengguk.wavespace.dto.WeeklyDigResponseDto.Previous;
import io.github.haengguk.wavespace.dto.WeeklyDigSummaryDto;
import io.github.haengguk.wavespace.dto.WeeklyDigSummaryDto.SummarySong;
import io.github.haengguk.wavespace.exceptions.BusinessException;
import io.github.haengguk.wavespace.exceptions.ErrorCode;
import io.github.haengguk.wavespace.models.DigAction;
import io.github.haengguk.wavespace.models.DigSource;
import io.github.haengguk.wavespace.models.Song;
import io.github.haengguk.wavespace.models.WeeklyDigCreatedBy;
import io.github.haengguk.wavespace.models.WeeklyDigItemState;
import io.github.haengguk.wavespace.models.WeeklyDigStatus;
import io.github.haengguk.wavespace.repositories.SongRepository;
import io.github.haengguk.wavespace.repositories.WeeklyDigRepository;
import io.github.haengguk.wavespace.repositories.WeeklyDigRepository.ItemRow;
import io.github.haengguk.wavespace.repositories.WeeklyDigRepository.ItemStateRow;
import io.github.haengguk.wavespace.repositories.WeeklyDigRepository.WeeklyDigRow;
import io.github.haengguk.wavespace.security.EmailVerificationPolicy;
import io.github.haengguk.wavespace.services.DigSessionService.Pick;
import io.github.haengguk.wavespace.services.PreviewService.SongPreviews;
import lombok.extern.slf4j.Slf4j;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Propagation;
import org.springframework.transaction.annotation.Transactional;

import java.time.Clock;
import java.time.DayOfWeek;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.time.temporal.TemporalAdjusters;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.EnumMap;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.Set;
import java.util.function.Function;
import java.util.stream.Collectors;

// 주간 디깅. 사용자·주마다 고정 묶음 하나이고 주의 기준은 한국 시간 월요일.
// 곡마다의 상태(담음·넘김·평가함)는 저장하지 않고 리뷰와 디깅 판단 기록에서 조회 때 계산
@Slf4j
@Service
public class WeeklyDigService {

    // 묶음 보장 결과. 배치가 실행 기록에 만든 수·후보 부족 수를 셀 때 씀
    public enum Outcome {
        CREATED,
        EXISTING,
        NOT_ENOUGH
    }

    // users는 대상 수, existing은 대상으로 고른 뒤 탭 열기가 먼저 만든 경우, capped는 상한에 걸려 남은 회원이 있음
    public record BatchResult(int users, int created, int existing, int skipped, int failed, int purged,
            boolean capped) {
    }

    private static final int SUMMARY_SONGS = 3;

    private final DigSessionService digSessionService;
    private final DigCandidateFinder finder;
    private final WeeklyDigRepository repository;
    private final WeeklyDigWriter writer;
    private final WeeklyDigReasons reasons;
    private final SongRepository songRepository;
    private final PreviewService previewService;
    private final EmailVerificationPolicy emailVerificationPolicy;
    private final DigWeeklyProperties properties;
    private final Clock clock;

    public WeeklyDigService(DigSessionService digSessionService, DigCandidateFinder finder,
            WeeklyDigRepository repository, WeeklyDigWriter writer, WeeklyDigReasons reasons,
            SongRepository songRepository, PreviewService previewService,
            EmailVerificationPolicy emailVerificationPolicy, DigWeeklyProperties properties, Clock clock) {
        this.digSessionService = digSessionService;
        this.finder = finder;
        this.repository = repository;
        this.writer = writer;
        this.reasons = reasons;
        this.songRepository = songRepository;
        this.previewService = previewService;
        this.emailVerificationPolicy = emailVerificationPolicy;
        this.properties = properties;
        this.clock = clock;
    }

    public static LocalDate weekStartOf(LocalDate day) {
        return day.with(TemporalAdjusters.previousOrSame(DayOfWeek.MONDAY));
    }

    public LocalDate currentWeekStart() {
        return weekStartOf(LocalDate.now(clock));
    }

    // 이번 주 묶음이 없으면 만듦. 고르기는 조회가 길고 외부 호출이 없어 트랜잭션 밖에서 하고 저장만 짧게 묶음.
    // 동시에 만들면 먼저 저장된 묶음을 씀
    @Transactional(propagation = Propagation.NOT_SUPPORTED)
    public Outcome ensureCurrent(Long userId, WeeklyDigCreatedBy createdBy) {
        LocalDate weekStart = currentWeekStart();
        if (repository.find(userId, weekStart).isPresent()) {
            return Outcome.EXISTING;
        }

        Set<String> recent = finder.weeklyDigKeys(userId, weekStart.minusWeeks(properties.excludeWeeks()),
                weekStart);
        List<Pick> picks = digSessionService.pickWeekly(userId, weekStart, recent, properties.size());
        if (picks.size() < properties.minSize()) {
            // 고르는 사이 다른 요청이 저장한 묶음의 곡은 이미 나온 곡으로 빠져 후보가 모자라 보임
            return repository.find(userId, weekStart).isPresent() ? Outcome.EXISTING : Outcome.NOT_ENOUGH;
        }
        List<ItemRow> items = new ArrayList<>();
        for (int i = 0; i < picks.size(); i++) {
            items.add(reasons.toItem(i + 1, picks.get(i)));
        }
        return writer.save(userId, weekStart, createdBy, LocalDateTime.now(clock), items).isPresent()
                ? Outcome.CREATED : Outcome.EXISTING;
    }

    // 월요일 배치. 보관 기간이 지난 묶음을 지운 뒤 최근 방문 회원의 이번 주 묶음을 미리 만듦.
    // 한 명의 실패가 다음 회원을 막지 않고, 못 만든 회원은 이번 주 탭을 열 때 만들어짐
    @Transactional(propagation = Propagation.NOT_SUPPORTED)
    public BatchResult runBatch() {
        LocalDate weekStart = currentWeekStart();
        int purged = repository.deleteBefore(weekStart.minusWeeks(properties.retentionWeeks()));
        // 상한을 넘는지 보려고 한 명 더 읽음
        List<Long> targets = repository.findBatchTargets(weekStart,
                LocalDate.now(clock).minusDays(properties.visitDays()), LocalDateTime.now(clock),
                emailVerificationPolicy.isRequired(), properties.maxUsers() + 1);
        boolean capped = targets.size() > properties.maxUsers();
        List<Long> users = capped ? targets.subList(0, properties.maxUsers()) : targets;
        Map<Outcome, Integer> counts = new EnumMap<>(Outcome.class);
        int failed = 0;
        for (Long userId : users) {
            try {
                counts.merge(ensureCurrent(userId, WeeklyDigCreatedBy.BATCH), 1, Integer::sum);
            } catch (RuntimeException e) {
                failed++;
                log.warn("주간 디깅 묶음 생성 실패(회원 {}): {}", userId, e.getClass().getSimpleName());
            }
        }
        return new BatchResult(users.size(), counts.getOrDefault(Outcome.CREATED, 0),
                counts.getOrDefault(Outcome.EXISTING, 0), counts.getOrDefault(Outcome.NOT_ENOUGH, 0), failed,
                purged, capped);
    }

    // 이번 주 탭을 열었을 때. 묶음이 없으면 그 자리에서 만들고 현재 묶음을 돌려줌
    @Transactional(propagation = Propagation.NOT_SUPPORTED)
    public WeeklyDigResponseDto open(Long userId) {
        if (ensureCurrent(userId, WeeklyDigCreatedBy.OPEN) == Outcome.NOT_ENOUGH) {
            return WeeklyDigResponseDto.notEnough();
        }
        return getCurrent(userId);
    }

    // 홈 머리용. 배치가 만들지 못한 회원(가입 직후·월요일 뒤 첫 방문)도 이번 주 탭을 열지 않고 다음 곡이 보이도록
    // 묶음을 보장한 뒤 요약을 돌려줌. 미리듣기 확인이 없어 외부 호출 없음
    @Transactional(propagation = Propagation.NOT_SUPPORTED)
    public WeeklyDigSummaryDto prepareSummary(Long userId) {
        ensureCurrent(userId, WeeklyDigCreatedBy.HOME);
        return getSummary(userId);
    }

    // 미리듣기 확인에 외부 호출이 있어 트랜잭션 없이 조회만. 남은 곡이 없으면 iTunes를 부르지 않음
    @Transactional(propagation = Propagation.NOT_SUPPORTED)
    public WeeklyDigResponseDto getCurrent(Long userId) {
        LocalDate weekStart = currentWeekStart();
        Optional<WeeklyDigRow> dig = repository.find(userId, weekStart);
        if (dig.isEmpty()) {
            return WeeklyDigResponseDto.none();
        }
        // 관리 화면 디깅 퍼널의 "열어 봄". 홈 요약 조회는 열어 본 것으로 치지 않음
        repository.markOpened(dig.get().id(), LocalDateTime.now(clock));

        List<ItemStateRow> rows = repository.findItems(dig.get().id());
        Map<Long, WeeklyDigItemState> states = new HashMap<>();
        rows.forEach(row -> states.put(row.songId(), stateOf(row)));
        Map<Long, Song> songs = songRepository.findAllById(rows.stream().map(ItemStateRow::songId).toList()).stream()
                .collect(Collectors.toMap(Song::getId, Function.identity()));
        List<Song> pending = rows.stream()
                .filter(row -> states.get(row.songId()) == WeeklyDigItemState.PENDING)
                .map(row -> songs.get(row.songId()))
                .filter(song -> song != null && song.isActive())
                .toList();
        SongPreviews previews = pending.isEmpty() ? new SongPreviews(Map.of(), false)
                : previewService.songPreviews(pending);

        List<DigCardDto> cards = new ArrayList<>();
        List<WeeklyDigItemDto> items = new ArrayList<>();
        for (ItemStateRow row : rows) {
            Song song = songs.get(row.songId());
            WeeklyDigItemState state = states.get(row.songId());
            if (state == WeeklyDigItemState.PENDING) {
                PreviewTrackResponseDto preview = song == null || !song.isActive() ? null
                        : previews.byTrackId().get(song.getItunesTrackId());
                if (preview == null) {
                    state = WeeklyDigItemState.UNAVAILABLE;
                } else {
                    cards.add(new DigCardDto(DigSongDto.from(song), preview.previewUrl(),
                            DigSource.valueOf(row.source()), reasons.toReason(row)));
                }
            }
            if (song != null) {
                items.add(new WeeklyDigItemDto(DigSongDto.from(song), state));
            }
        }
        if (cards.isEmpty() && previews.failed()) {
            throw new BusinessException(ErrorCode.EXTERNAL_API_UNAVAILABLE,
                    "미리듣기를 불러오지 못했습니다. 잠시 후 다시 시도해 주세요.");
        }

        Tally tally = Tally.of(states.values());
        // 미리듣기가 없는 곡만 남으면 더 들을 카드가 없어 모두 들은 것으로 봄
        WeeklyDigStatus status = cards.isEmpty() ? WeeklyDigStatus.DONE : WeeklyDigStatus.READY;
        return new WeeklyDigResponseDto(status, null, weekStart, rows.size(), tally.count(WeeklyDigItemState.SAVED),
                tally.count(WeeklyDigItemState.RATED), tally.count(WeeklyDigItemState.SKIPPED), cards, items,
                previous(userId, weekStart));
    }

    // 홈 머리용. DB만 읽어 미리듣기가 없는 곡도 남은 곡으로 셈
    @Transactional(readOnly = true)
    public WeeklyDigSummaryDto getSummary(Long userId) {
        LocalDate weekStart = currentWeekStart();
        return repository.find(userId, weekStart)
                .map(dig -> {
                    List<ItemStateRow> rows = repository.findItems(dig.id());
                    Tally tally = Tally.of(rows.stream().map(WeeklyDigService::stateOf).toList());
                    int remaining = tally.count(WeeklyDigItemState.PENDING);
                    return new WeeklyDigSummaryDto(remaining > 0 ? WeeklyDigStatus.READY : WeeklyDigStatus.DONE,
                            weekStart, rows.size(), remaining, tally.count(WeeklyDigItemState.SAVED),
                            tally.count(WeeklyDigItemState.RATED), summarySongs(rows, remaining > 0));
                })
                .orElseGet(WeeklyDigSummaryDto::none);
    }

    // 남은 곡이 있으면 다음에 들을 순서 그대로, 다 들었으면 넘긴 곡을 뒤로. 스토어에서 내려간 곡은 제외
    private List<SummarySong> summarySongs(List<ItemStateRow> rows, boolean hasRemaining) {
        List<Long> songIds = rows.stream()
                .filter(row -> !hasRemaining || stateOf(row) == WeeklyDigItemState.PENDING)
                .sorted(Comparator.comparing(row -> stateOf(row) == WeeklyDigItemState.SKIPPED))
                .map(ItemStateRow::songId)
                .toList();
        Map<Long, Song> songs = songRepository.findAllById(songIds).stream()
                .collect(Collectors.toMap(Song::getId, Function.identity()));
        return songIds.stream()
                .map(songs::get)
                .filter(song -> song != null && song.isActive())
                .limit(SUMMARY_SONGS)
                .map(SummarySong::from)
                .toList();
    }

    private Previous previous(Long userId, LocalDate weekStart) {
        LocalDate previousWeek = weekStart.minusWeeks(1);
        return repository.find(userId, previousWeek)
                .map(dig -> {
                    List<ItemStateRow> rows = repository.findItems(dig.id());
                    Tally tally = Tally.of(rows.stream().map(WeeklyDigService::stateOf).toList());
                    return new Previous(previousWeek, rows.size(), tally.count(WeeklyDigItemState.SAVED),
                            tally.count(WeeklyDigItemState.RATED));
                })
                .orElse(null);
    }

    // 리뷰가 있으면 평가함. 없으면 묶음이 만들어진 뒤의 디깅 판단. 평가 판단(RATE)인데 리뷰가 없으면 리뷰를 나중에 지운
    // 경우라 판단한 곡으로 보고 평가함
    private static WeeklyDigItemState stateOf(ItemStateRow row) {
        if (row.rated()) {
            return WeeklyDigItemState.RATED;
        }
        if (row.action() == null) {
            return WeeklyDigItemState.PENDING;
        }
        return switch (DigAction.valueOf(row.action())) {
            case SAVE -> WeeklyDigItemState.SAVED;
            case SKIP -> WeeklyDigItemState.SKIPPED;
            case RATE -> WeeklyDigItemState.RATED;
        };
    }

    private record Tally(Map<WeeklyDigItemState, Integer> counts) {

        static Tally of(Iterable<WeeklyDigItemState> states) {
            Map<WeeklyDigItemState, Integer> counts = new EnumMap<>(WeeklyDigItemState.class);
            states.forEach(state -> counts.merge(state, 1, Integer::sum));
            return new Tally(counts);
        }

        int count(WeeklyDigItemState state) {
            return counts.getOrDefault(state, 0);
        }
    }
}
