package io.github.haengguk.wavespace.services;

import io.github.haengguk.wavespace.models.Job;
import io.github.haengguk.wavespace.models.JobTrigger;
import io.github.haengguk.wavespace.services.jobs.JobOutcome;
import io.github.haengguk.wavespace.services.jobs.JobRunRecorder;
import io.github.haengguk.wavespace.services.jobs.JobRunners;
import org.junit.jupiter.api.Test;
import org.springframework.boot.test.context.runner.ApplicationContextRunner;

import java.util.function.Supplier;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

class TasteNeighborJobConfigurationTests {

    private final ApplicationContextRunner runner = new ApplicationContextRunner()
            .withUserConfiguration(TasteNeighborJob.class)
            .withBean(JobRunners.class, () -> mock(JobRunners.class))
            .withBean(JobRunRecorder.class, () -> mock(JobRunRecorder.class));

    @Test
    void 설정이_없으면_취향_이웃_계산이_켜진다() {
        runner.run(context -> assertThat(context).hasSingleBean(TasteNeighborJob.class));
    }

    @Test
    void sync_enabled가_false이면_취향_이웃_계산이_켜지지_않는다() {
        runner.withPropertyValues("app.taste.sync-enabled=false")
                .run(context -> assertThat(context).doesNotHaveBean(TasteNeighborJob.class));
    }

    @Test
    void 예약_실행은_취향_이웃_계산_작업으로_기록한다() {
        JobRunners runners = mock(JobRunners.class);
        JobRunRecorder recorder = mock(JobRunRecorder.class);
        Supplier<JobOutcome> body = () -> null;
        when(runners.body(Job.TASTE_NEIGHBOR_SYNC)).thenReturn(body);

        new TasteNeighborJob(recorder, runners).sync();

        verify(recorder).run(Job.TASTE_NEIGHBOR_SYNC, JobTrigger.SCHEDULE, null, body);
    }
}
