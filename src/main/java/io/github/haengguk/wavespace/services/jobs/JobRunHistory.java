package io.github.haengguk.wavespace.services.jobs;

import io.github.haengguk.wavespace.models.Job;
import io.github.haengguk.wavespace.models.JobRun;
import io.github.haengguk.wavespace.models.JobRunStatus;
import io.github.haengguk.wavespace.repositories.JobRunRepository;
import org.springframework.data.domain.PageRequest;
import org.springframework.stereotype.Component;

import java.util.List;
import java.util.Set;

@Component
public class JobRunHistory {

    // 건너뜀은 아무것도 하지 않은 실행이라 연속 실패를 끊지도 늘리지도 않음
    private static final Set<JobRunStatus> DECISIVE = Set.of(JobRunStatus.SUCCEEDED, JobRunStatus.PARTIAL,
            JobRunStatus.FAILED);
    private static final int FAILURE_WINDOW = 30;

    private final JobRunRepository repository;

    public JobRunHistory(JobRunRepository repository) {
        this.repository = repository;
    }

    public int consecutiveFailures(Job job) {
        List<JobRun> recent = repository.findByJobAndStatusInOrderByStartedAtDescIdDesc(job, DECISIVE,
                PageRequest.of(0, FAILURE_WINDOW));
        int failures = 0;
        for (JobRun run : recent) {
            if (run.getStatus() != JobRunStatus.FAILED) {
                break;
            }
            failures++;
        }
        return failures;
    }
}
