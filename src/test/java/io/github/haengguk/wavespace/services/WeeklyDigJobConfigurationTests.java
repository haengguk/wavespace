package io.github.haengguk.wavespace.services;

import io.github.haengguk.wavespace.config.DigWeeklyProperties;
import io.github.haengguk.wavespace.models.Job;
import io.github.haengguk.wavespace.models.JobTrigger;
import io.github.haengguk.wavespace.services.jobs.JobOutcome;
import io.github.haengguk.wavespace.services.jobs.JobRunRecorder;
import io.github.haengguk.wavespace.services.jobs.JobRunners;
import org.junit.jupiter.api.Test;
import org.springframework.boot.test.context.runner.ApplicationContextRunner;

import java.util.function.Supplier;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

class WeeklyDigJobConfigurationTests {

    private final ApplicationContextRunner runner = new ApplicationContextRunner()
            .withUserConfiguration(WeeklyDigJob.class)
            .withBean(JobRunners.class, () -> mock(JobRunners.class))
            .withBean(JobRunRecorder.class, () -> mock(JobRunRecorder.class));

    @Test
    void 설정이_없으면_주간_디깅_배치가_켜진다() {
        runner.run(context -> assertThat(context).hasSingleBean(WeeklyDigJob.class));
    }

    @Test
    void enabled가_false이면_주간_디깅_배치가_켜지지_않는다() {
        runner.withPropertyValues("app.dig.weekly.enabled=false")
                .run(context -> assertThat(context).doesNotHaveBean(WeeklyDigJob.class));
    }

    @Test
    void 예약_실행은_주간_디깅_작업으로_기록한다() {
        JobRunners runners = mock(JobRunners.class);
        JobRunRecorder recorder = mock(JobRunRecorder.class);
        Supplier<JobOutcome> body = () -> null;
        when(runners.body(Job.WEEKLY_DIG)).thenReturn(body);

        new WeeklyDigJob(recorder, runners).prepare();

        verify(recorder).run(Job.WEEKLY_DIG, JobTrigger.SCHEDULE, null, body);
    }

    @Test
    void 보관_기간이_다시_넣지_않는_기간보다_짧으면_시작하지_않는다() {
        assertThatThrownBy(() -> new DigWeeklyProperties(15, 5, 4, true, "0 0 6 * * MON", 30, 3, 500))
                .isInstanceOf(IllegalArgumentException.class);
        assertThatThrownBy(() -> new DigWeeklyProperties(21, 5, 4, true, "0 0 6 * * MON", 30, 12, 500))
                .isInstanceOf(IllegalArgumentException.class);
    }
}
