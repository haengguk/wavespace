package io.github.haengguk.wavespace.services;

import io.github.haengguk.wavespace.config.ClockConfig;
import io.github.haengguk.wavespace.config.DigWeeklyProperties;
import io.github.haengguk.wavespace.dto.DigReasonDto;
import io.github.haengguk.wavespace.models.DigSource;
import io.github.haengguk.wavespace.models.JobRunStatus;
import io.github.haengguk.wavespace.models.WeeklyDigCreatedBy;
import io.github.haengguk.wavespace.repositories.DigCandidateRepository.SongRef;
import io.github.haengguk.wavespace.repositories.SongRepository;
import io.github.haengguk.wavespace.repositories.WeeklyDigRepository;
import io.github.haengguk.wavespace.repositories.WeeklyDigRepository.WeeklyDigRow;
import io.github.haengguk.wavespace.security.EmailVerificationPolicy;
import io.github.haengguk.wavespace.services.DigSessionService.Pick;
import io.github.haengguk.wavespace.services.WeeklyDigService.BatchResult;
import io.github.haengguk.wavespace.services.jobs.JobOutcome;
import io.github.haengguk.wavespace.services.jobs.JobOutcomes;
import org.junit.jupiter.api.Test;

import java.time.Clock;
import java.time.Instant;
import java.time.LocalDate;
import java.util.List;
import java.util.Optional;
import java.util.Set;
import java.util.stream.LongStream;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyInt;
import static org.mockito.ArgumentMatchers.anyLong;
import static org.mockito.ArgumentMatchers.anySet;
import static org.mockito.ArgumentMatchers.argThat;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

// 월요일 배치의 회원별 결과 집계와 실행 기록 상태. 대상 선정 SQL은 PostgreSQL 통합 테스트에서 확인
class WeeklyDigBatchTests {

    // 2026-12-14(월) 09:00 한국 시간
    private static final Clock CLOCK = Clock.fixed(Instant.parse("2026-12-14T00:00:00Z"), ClockConfig.SERVICE_ZONE);
    private static final LocalDate WEEK = LocalDate.of(2026, 12, 14);

    private final DigSessionService digSessionService = mock(DigSessionService.class);
    private final DigCandidateFinder finder = mock(DigCandidateFinder.class);
    private final WeeklyDigRepository repository = mock(WeeklyDigRepository.class);
    private final WeeklyDigWriter writer = mock(WeeklyDigWriter.class);
    private final EmailVerificationPolicy policy = mock(EmailVerificationPolicy.class);

    @Test
    void 한_명이_실패해도_나머지_회원의_묶음을_만들고_부분_성공으로_남긴다() {
        WeeklyDigService service = service(500);
        when(repository.deleteBefore(LocalDate.of(2026, 9, 21))).thenReturn(3);
        when(policy.isRequired()).thenReturn(true);
        when(repository.findBatchTargets(eq(WEEK), eq(LocalDate.of(2026, 11, 14)), any(), eq(true), eq(501)))
                .thenReturn(List.of(1L, 2L, 3L, 4L));
        when(repository.find(anyLong(), eq(WEEK))).thenReturn(Optional.empty());
        when(repository.find(4L, WEEK)).thenReturn(Optional.of(new WeeklyDigRow(40L, WEEK, 15)));
        when(finder.weeklyDigKeys(anyLong(), any(), any())).thenReturn(Set.of());
        when(digSessionService.pickWeekly(eq(1L), eq(WEEK), anySet(), eq(15))).thenReturn(picks(5));
        when(digSessionService.pickWeekly(eq(2L), eq(WEEK), anySet(), eq(15)))
                .thenThrow(new IllegalStateException("조회 실패"));
        when(digSessionService.pickWeekly(eq(3L), eq(WEEK), anySet(), eq(15))).thenReturn(picks(2));
        when(writer.save(eq(1L), eq(WEEK), eq(WeeklyDigCreatedBy.BATCH), any(), any())).thenReturn(Optional.of(10L));

        BatchResult result = service.runBatch();

        assertThat(result).isEqualTo(new BatchResult(4, 1, 1, 1, 1, 3, false));
        verify(writer).save(eq(1L), eq(WEEK), eq(WeeklyDigCreatedBy.BATCH), any(),
                argThat(items -> items.size() == 5));
        JobOutcome outcome = JobOutcomes.weeklyDig(result);
        assertThat(outcome.status()).isEqualTo(JobRunStatus.PARTIAL);
        assertThat(outcome.summary()).isEqualTo("대상 4명, 묶음 1개 생성, 후보 부족 1명, 실패 1명, 지난 묶음 3개 삭제");
        assertThat(outcome.result()).containsEntry("users", 4).containsEntry("created", 1)
                .containsEntry("existing", 1).containsEntry("skipped", 1).containsEntry("failed", 1)
                .containsEntry("purged", 3).containsEntry("capped", false);
    }

    @Test
    void 상한을_넘으면_상한까지만_만들고_성공으로_남긴다() {
        WeeklyDigService service = service(2);
        when(repository.findBatchTargets(any(), any(), any(), eq(false), eq(3))).thenReturn(List.of(1L, 2L, 3L));
        when(repository.find(anyLong(), eq(WEEK))).thenReturn(Optional.empty());
        when(finder.weeklyDigKeys(anyLong(), any(), any())).thenReturn(Set.of());
        when(digSessionService.pickWeekly(anyLong(), eq(WEEK), anySet(), anyInt())).thenReturn(picks(5));
        when(writer.save(anyLong(), eq(WEEK), eq(WeeklyDigCreatedBy.BATCH), any(), any()))
                .thenReturn(Optional.of(10L));

        BatchResult result = service.runBatch();

        assertThat(result).isEqualTo(new BatchResult(2, 2, 0, 0, 0, 0, true));
        verify(digSessionService, never()).pickWeekly(eq(3L), any(), any(), anyInt());
        JobOutcome outcome = JobOutcomes.weeklyDig(result);
        assertThat(outcome.status()).isEqualTo(JobRunStatus.SUCCEEDED);
        assertThat(outcome.summary()).endsWith("상한에 걸려 남은 회원은 탭을 열 때 생성");
    }

    @Test
    void 대상이_모두_실패하면_실패이고_대상이_없으면_성공이다() {
        assertThat(JobOutcomes.weeklyDig(new BatchResult(2, 0, 0, 0, 2, 0, false)).status())
                .isEqualTo(JobRunStatus.FAILED);
        assertThat(JobOutcomes.weeklyDig(new BatchResult(0, 0, 0, 0, 0, 1, false)).status())
                .isEqualTo(JobRunStatus.SUCCEEDED);
    }

    private WeeklyDigService service(int maxUsers) {
        DigWeeklyProperties properties = new DigWeeklyProperties(15, 5, 4, true, "0 0 6 * * MON", 30, 12, maxUsers);
        return new WeeklyDigService(digSessionService, finder, repository, writer, new WeeklyDigReasons(),
                mock(SongRepository.class), mock(PreviewService.class), policy, properties, CLOCK);
    }

    private static List<Pick> picks(int count) {
        return LongStream.rangeClosed(1, count)
                .mapToObj(id -> new Pick(new SongRef(id, "곡 " + id, "가수 " + id, id, null), DigSource.CHART,
                        DigReasonDto.ofGenre(null)))
                .toList();
    }
}
