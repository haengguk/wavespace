package io.github.haengguk.wavespace.services;

import io.github.haengguk.wavespace.models.Job;
import io.github.haengguk.wavespace.models.JobTrigger;
import io.github.haengguk.wavespace.services.jobs.JobRunRecorder;
import io.github.haengguk.wavespace.services.jobs.JobRunners;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;

// 취향 이웃 매일 새벽 전체 계산. 외부 호출이 없어 카탈로그 배치와 따로 켜고 끔
@Component
@ConditionalOnProperty(name = "app.taste.sync-enabled", havingValue = "true", matchIfMissing = true)
public class TasteNeighborJob {

    private final JobRunRecorder recorder;
    private final JobRunners runners;

    public TasteNeighborJob(JobRunRecorder recorder, JobRunners runners) {
        this.recorder = recorder;
        this.runners = runners;
    }

    @Scheduled(cron = "${app.taste.sync-cron:0 55 3 * * *}", zone = "Asia/Seoul")
    public void sync() {
        recorder.run(Job.TASTE_NEIGHBOR_SYNC, JobTrigger.SCHEDULE, null, runners.body(Job.TASTE_NEIGHBOR_SYNC));
    }
}
