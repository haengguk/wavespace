package io.github.haengguk.wavespace.services.jobs;

import io.github.haengguk.wavespace.models.JobRunStatus;
import org.springframework.web.client.RestClientResponseException;

import java.util.Map;

// 실행 한 번의 결과. result는 화면이 숫자를 다시 읽을 때 쓰는 원본, summary는 사람이 읽는 한 줄
public record JobOutcome(JobRunStatus status, String summary, Map<String, Object> result, String error) {

    public static JobOutcome of(JobRunStatus status, String summary, Map<String, Object> result) {
        return new JobOutcome(status, summary, result, null);
    }

    public static JobOutcome skipped(String reason) {
        return new JobOutcome(JobRunStatus.SKIPPED, reason, null, null);
    }

    public static JobOutcome failed(RuntimeException exception) {
        return new JobOutcome(JobRunStatus.FAILED, null, null, describe(exception));
    }

    // 예외 메시지에 키가 담긴 요청 주소가 들어 있을 수 있어 종류와 HTTP 상태만
    static String describe(RuntimeException exception) {
        String name = exception.getClass().getSimpleName();
        if (exception instanceof RestClientResponseException response) {
            return name + " " + response.getStatusCode().value();
        }
        return name;
    }
}
