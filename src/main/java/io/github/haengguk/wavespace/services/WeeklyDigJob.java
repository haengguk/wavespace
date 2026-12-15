package io.github.haengguk.wavespace.services;

import io.github.haengguk.wavespace.models.Job;
import io.github.haengguk.wavespace.models.JobTrigger;
import io.github.haengguk.wavespace.services.jobs.JobRunRecorder;
import io.github.haengguk.wavespace.services.jobs.JobRunners;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;

// 주간 디깅 월요일 배치. 외부 호출이 없어 카탈로그 배치와 따로 켜고 끔
@Component
@ConditionalOnProperty(name = "app.dig.weekly.enabled", havingValue = "true", matchIfMissing = true)
public class WeeklyDigJob {

    private final JobRunRecorder recorder;
    private final JobRunners runners;

    public WeeklyDigJob(JobRunRecorder recorder, JobRunners runners) {
        this.recorder = recorder;
        this.runners = runners;
    }

    @Scheduled(cron = "${app.dig.weekly.cron:0 0 6 * * MON}", zone = "Asia/Seoul")
    public void prepare() {
        recorder.run(Job.WEEKLY_DIG, JobTrigger.SCHEDULE, null, runners.body(Job.WEEKLY_DIG));
    }
}
