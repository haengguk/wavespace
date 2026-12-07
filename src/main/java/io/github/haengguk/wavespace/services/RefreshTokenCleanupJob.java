package io.github.haengguk.wavespace.services;

import io.github.haengguk.wavespace.models.Job;
import io.github.haengguk.wavespace.models.JobTrigger;
import io.github.haengguk.wavespace.services.jobs.JobOutcomes;
import io.github.haengguk.wavespace.services.jobs.JobRunRecorder;
import lombok.extern.slf4j.Slf4j;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;

import java.util.Map;

@Slf4j
@Component
public class RefreshTokenCleanupJob {

    private final RefreshTokenService refreshTokenService;
    private final JobRunRecorder recorder;

    public RefreshTokenCleanupJob(RefreshTokenService refreshTokenService, JobRunRecorder recorder) {
        this.refreshTokenService = refreshTokenService;
        this.recorder = recorder;
    }

    @Scheduled(cron = "${app.auth.cleanup-cron:0 20 3 * * *}", zone = "Asia/Seoul")
    public void purge() {
        recorder.run(Job.REFRESH_TOKEN_CLEANUP, JobTrigger.SCHEDULE, null, () -> {
            int removed = refreshTokenService.purgeStale();
            log.info("만료·폐기된 리프레시 토큰 {}건 정리", removed);
            return JobOutcomes.cleanup("만료·폐기된 리프레시 토큰 %d건 정리".formatted(removed),
                    Map.of("removed", removed));
        });
    }
}
