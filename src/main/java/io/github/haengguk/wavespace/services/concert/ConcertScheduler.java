package io.github.haengguk.wavespace.services.concert;

import io.github.haengguk.wavespace.models.Job;
import io.github.haengguk.wavespace.models.JobTrigger;
import io.github.haengguk.wavespace.services.jobs.JobRunRecorder;
import io.github.haengguk.wavespace.services.jobs.JobRunners;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;

// 상시 실행 인스턴스 하나에서만 켬. 여러 곳에서 돌면 KOPIS 호출이 겹쳐 IP 차단 위험
@Component
@ConditionalOnProperty(name = "app.concert.sync.enabled", havingValue = "true")
public class ConcertScheduler {

    private final JobRunRecorder recorder;
    private final JobRunners runners;

    public ConcertScheduler(JobRunRecorder recorder, JobRunners runners) {
        this.recorder = recorder;
        this.runners = runners;
    }

    // 예외는 JobRunRecorder가 받아 실패 기록으로 남김
    @Scheduled(cron = "${app.concert.sync.cron:0 30 5 * * *}", zone = "${app.concert.sync.zone:Asia/Seoul}")
    public void syncConcerts() {
        recorder.run(Job.CONCERT_SYNC, JobTrigger.SCHEDULE, null, runners.body(Job.CONCERT_SYNC));
    }
}
