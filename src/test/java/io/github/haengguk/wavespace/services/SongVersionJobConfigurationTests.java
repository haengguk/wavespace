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

class SongVersionJobConfigurationTests {

    private final ApplicationContextRunner runner = new ApplicationContextRunner()
            .withUserConfiguration(SongVersionJob.class)
            .withBean(JobRunners.class, () -> mock(JobRunners.class))
            .withBean(JobRunRecorder.class, () -> mock(JobRunRecorder.class));

    @Test
    void 설정이_없으면_같은_곡_묶기가_켜진다() {
        runner.run(context -> assertThat(context).hasSingleBean(SongVersionJob.class));
    }

    @Test
    void sync_enabled가_false이면_같은_곡_묶기가_켜지지_않는다() {
        runner.withPropertyValues("app.song-versions.sync-enabled=false")
                .run(context -> assertThat(context).doesNotHaveBean(SongVersionJob.class));
    }

    @Test
    void 예약_실행은_같은_곡_묶기_작업으로_기록한다() {
        JobRunners runners = mock(JobRunners.class);
        JobRunRecorder recorder = mock(JobRunRecorder.class);
        Supplier<JobOutcome> body = () -> null;
        when(runners.body(Job.SONG_VERSION_LINK)).thenReturn(body);

        new SongVersionJob(recorder, runners).link();

        verify(recorder).run(Job.SONG_VERSION_LINK, JobTrigger.SCHEDULE, null, body);
    }
}
