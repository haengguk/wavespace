package io.github.haengguk.wavespace.models;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import lombok.AccessLevel;
import lombok.Getter;
import lombok.NoArgsConstructor;
import org.hibernate.annotations.JdbcTypeCode;
import org.hibernate.type.SqlTypes;

import java.time.LocalDateTime;
import java.util.Map;

@Entity
@Getter
@NoArgsConstructor(access = AccessLevel.PROTECTED)
@Table(name = "job_runs")
public class JobRun {

    public static final int MAX_SUMMARY_LENGTH = 500;
    public static final int MAX_ERROR_LENGTH = 200;

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false, length = 32)
    private Job job;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false, length = 16)
    private JobTrigger trigger;

    @Column(name = "triggered_by")
    private Long triggeredBy;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false, length = 16)
    private JobRunStatus status;

    @Column(name = "started_at", nullable = false)
    private LocalDateTime startedAt;

    @Column(name = "finished_at")
    private LocalDateTime finishedAt;

    @Column(length = MAX_SUMMARY_LENGTH)
    private String summary;

    // 서비스 결과 레코드의 숫자 그대로. 화면 지표·문장은 summary가 맡음
    @JdbcTypeCode(SqlTypes.JSON)
    private Map<String, Object> result;

    @Column(length = MAX_ERROR_LENGTH)
    private String error;

    public JobRun(Job job, JobTrigger trigger, Long triggeredBy, LocalDateTime startedAt) {
        this.job = job;
        this.trigger = trigger;
        this.triggeredBy = triggeredBy;
        this.status = JobRunStatus.RUNNING;
        this.startedAt = startedAt;
    }

    public void finish(JobRunStatus status, String summary, Map<String, Object> result, String error,
            LocalDateTime finishedAt) {
        this.status = status;
        this.summary = truncate(summary, MAX_SUMMARY_LENGTH);
        this.result = result;
        this.error = truncate(error, MAX_ERROR_LENGTH);
        this.finishedAt = finishedAt;
    }

    public boolean isRunning() {
        return status == JobRunStatus.RUNNING;
    }

    private static String truncate(String value, int max) {
        return value == null || value.length() <= max ? value : value.substring(0, max);
    }
}
