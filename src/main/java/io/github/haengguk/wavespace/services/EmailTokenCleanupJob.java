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
public class EmailTokenCleanupJob {

    private final EmailTokenService emailTokenService;
    private final JobRunRecorder recorder;

    public EmailTokenCleanupJob(EmailTokenService emailTokenService, JobRunRecorder recorder) {
        this.emailTokenService = emailTokenService;
        this.recorder = recorder;
    }

    @Scheduled(cron = "${app.mail.token-cleanup-cron:0 40 3 * * *}", zone = "Asia/Seoul")
    public void purge() {
        recorder.run(Job.EMAIL_TOKEN_CLEANUP, JobTrigger.SCHEDULE, null, () -> {
            int removed = emailTokenService.purgeStale();
            log.info("만료된 이메일 토큰 {}건 정리", removed);
            return JobOutcomes.cleanup("만료된 이메일 토큰 %d건 정리".formatted(removed), Map.of("removed", removed));
        });
    }
}
