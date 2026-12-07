package io.github.haengguk.wavespace.dto;

import io.github.haengguk.wavespace.models.Job;
import io.github.haengguk.wavespace.models.JobRunStatus;
import io.github.haengguk.wavespace.models.JobTrigger;

import java.time.LocalDateTime;
import java.util.Map;

// triggeredBy는 수동 실행일 때만
public record AdminJobRunDto(Long id, Job job, JobTrigger trigger, Actor triggeredBy, JobRunStatus status,
        LocalDateTime startedAt, LocalDateTime finishedAt, String summary, Map<String, Object> result,
        String error) {

    public record Actor(Long id, String username) {
    }
}
