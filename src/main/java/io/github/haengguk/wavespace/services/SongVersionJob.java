package io.github.haengguk.wavespace.services;

import io.github.haengguk.wavespace.models.Job;
import io.github.haengguk.wavespace.models.JobTrigger;
import io.github.haengguk.wavespace.services.jobs.JobRunRecorder;
import io.github.haengguk.wavespace.services.jobs.JobRunners;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;

// 곡을 저장할 때 묶지 못한 같은 곡을 하루 한 번 찾아 묶음. 같은 순간에 저장돼 서로를 못 본 곡,
// 재검증에서 아티스트 번호나 길이가 채워진 곡이 대상
@Component
@ConditionalOnProperty(name = "app.song-versions.sync-enabled", havingValue = "true", matchIfMissing = true)
public class SongVersionJob {

    private final JobRunRecorder recorder;
    private final JobRunners runners;

    public SongVersionJob(JobRunRecorder recorder, JobRunners runners) {
        this.recorder = recorder;
        this.runners = runners;
    }

    @Scheduled(cron = "${app.song-versions.sync-cron:0 50 5 * * *}", zone = "Asia/Seoul")
    public void link() {
        recorder.run(Job.SONG_VERSION_LINK, JobTrigger.SCHEDULE, null, runners.body(Job.SONG_VERSION_LINK));
    }
}
