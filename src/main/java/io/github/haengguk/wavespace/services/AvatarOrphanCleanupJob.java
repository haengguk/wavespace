package io.github.haengguk.wavespace.services;

import io.github.haengguk.wavespace.media.MediaProperties;
import io.github.haengguk.wavespace.models.Job;
import io.github.haengguk.wavespace.models.JobTrigger;
import io.github.haengguk.wavespace.services.jobs.JobOutcomes;
import io.github.haengguk.wavespace.services.jobs.JobRunRecorder;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;

// 목록 조회(ListObjects)가 R2 유료 요청(Class A)이라 주 1회. 저장소가 꺼진 서버는 기록 없이 건너뜀
@Component
public class AvatarOrphanCleanupJob {

    public static final String DEFAULT_CRON = "0 30 3 * * SUN";

    private final AvatarOrphanCleanupService cleanupService;
    private final JobRunRecorder recorder;
    private final MediaProperties mediaProperties;

    public AvatarOrphanCleanupJob(AvatarOrphanCleanupService cleanupService, JobRunRecorder recorder,
            MediaProperties mediaProperties) {
        this.cleanupService = cleanupService;
        this.recorder = recorder;
        this.mediaProperties = mediaProperties;
    }

    @Scheduled(cron = "${app.media.orphan-cleanup-cron:" + DEFAULT_CRON + "}", zone = "Asia/Seoul")
    public void purge() {
        if (!mediaProperties.enabled()) {
            return;
        }
        recorder.run(Job.AVATAR_ORPHAN_CLEANUP, JobTrigger.SCHEDULE, null,
                () -> JobOutcomes.avatarOrphans(cleanupService.cleanup()));
    }
}
