package io.github.haengguk.wavespace.services.jobs;

import io.github.haengguk.wavespace.models.Job;
import io.github.haengguk.wavespace.models.JobRunStatus;
import io.github.haengguk.wavespace.models.JobTrigger;
import org.junit.jupiter.api.Test;
import org.springframework.dao.DataAccessResourceFailureException;

import java.util.Map;
import java.util.Optional;
import java.util.concurrent.atomic.AtomicInteger;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

class JobRunRecorderTests {

    private final JobRunWriter writer = mock(JobRunWriter.class);
    private final JobRunRecorder recorder = new JobRunRecorder(writer, mock(JobRunHeartbeat.class));
    private final AtomicInteger bodies = new AtomicInteger();

    @Test
    void 다른_서버가_잡은_작업은_본문을_돌리지_않는다() {
        when(writer.start(Job.CHART_SYNC, JobTrigger.SCHEDULE, null)).thenReturn(Optional.empty());

        assertThat(run().status()).isEqualTo(JobRunStatus.SKIPPED);
        assertThat(bodies).hasValue(0);
        verify(writer, never()).finish(any(), any());
    }

    @Test
    void 기록을_남기지_못하는_DB_오류면_기록_없이_돌린다() {
        when(writer.start(Job.CHART_SYNC, JobTrigger.SCHEDULE, null))
                .thenThrow(new DataAccessResourceFailureException("down"));

        assertThat(run().status()).isEqualTo(JobRunStatus.SUCCEEDED);
        assertThat(bodies).hasValue(1);
        verify(writer, never()).finish(any(), any());
    }

    private JobOutcome run() {
        return recorder.run(Job.CHART_SYNC, JobTrigger.SCHEDULE, null, () -> {
            bodies.incrementAndGet();
            return JobOutcomes.cleanup("완료", Map.of());
        });
    }
}
