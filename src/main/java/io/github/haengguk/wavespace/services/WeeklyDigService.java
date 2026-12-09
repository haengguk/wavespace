package io.github.haengguk.wavespace.services;

import io.github.haengguk.wavespace.config.DigWeeklyProperties;
import io.github.haengguk.wavespace.dto.WeeklyDigResponseDto;
import io.github.haengguk.wavespace.models.WeeklyDigCreatedBy;
import io.github.haengguk.wavespace.repositories.WeeklyDigRepository;
import io.github.haengguk.wavespace.repositories.WeeklyDigRepository.ItemRow;
import io.github.haengguk.wavespace.repositories.WeeklyDigRepository.WeeklyDigRow;
import io.github.haengguk.wavespace.services.DigSessionService.Pick;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Propagation;
import org.springframework.transaction.annotation.Transactional;

import java.time.Clock;
import java.time.DayOfWeek;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.time.temporal.TemporalAdjusters;
import java.util.ArrayList;
import java.util.List;
import java.util.Optional;
import java.util.Set;

// 주간 디깅. 사용자·주마다 고정 묶음 하나이고 주의 기준은 한국 시간 월요일
@Service
public class WeeklyDigService {

    private final DigSessionService digSessionService;
    private final DigCandidateFinder finder;
    private final WeeklyDigRepository repository;
    private final WeeklyDigWriter writer;
    private final WeeklyDigReasons reasons;
    private final DigWeeklyProperties properties;
    private final Clock clock;

    public WeeklyDigService(DigSessionService digSessionService, DigCandidateFinder finder,
            WeeklyDigRepository repository, WeeklyDigWriter writer, WeeklyDigReasons reasons,
            DigWeeklyProperties properties, Clock clock) {
        this.digSessionService = digSessionService;
        this.finder = finder;
        this.repository = repository;
        this.writer = writer;
        this.reasons = reasons;
        this.properties = properties;
        this.clock = clock;
    }

    public LocalDate currentWeekStart() {
        return LocalDate.now(clock).with(TemporalAdjusters.previousOrSame(DayOfWeek.MONDAY));
    }

    // 이번 주 묶음이 없으면 만들고 있으면 그대로. 고르기는 조회가 길어 트랜잭션 밖에서 하고 저장만 짧게 묶음.
    // 동시에 만들면 먼저 저장된 묶음을 씀
    @Transactional(propagation = Propagation.NOT_SUPPORTED)
    public WeeklyDigResponseDto ensureCurrent(Long userId, WeeklyDigCreatedBy createdBy) {
        LocalDate weekStart = currentWeekStart();
        Optional<WeeklyDigRow> existing = repository.find(userId, weekStart);
        if (existing.isPresent()) {
            return WeeklyDigResponseDto.ready(weekStart, existing.get().total());
        }

        Set<String> recent = finder.weeklyDigKeys(userId, weekStart.minusWeeks(properties.excludeWeeks()),
                weekStart);
        List<Pick> picks = digSessionService.pickWeekly(userId, weekStart, recent, properties.size());
        if (picks.size() < properties.minSize()) {
            return WeeklyDigResponseDto.notEnough();
        }
        List<ItemRow> items = new ArrayList<>();
        for (int i = 0; i < picks.size(); i++) {
            items.add(reasons.toItem(i + 1, picks.get(i)));
        }
        if (writer.save(userId, weekStart, createdBy, LocalDateTime.now(clock), items).isPresent()) {
            return WeeklyDigResponseDto.ready(weekStart, items.size());
        }
        return repository.find(userId, weekStart)
                .map(row -> WeeklyDigResponseDto.ready(weekStart, row.total()))
                .orElseThrow(() -> new IllegalStateException("먼저 저장된 주간 디깅 묶음을 찾지 못했습니다."));
    }
}
