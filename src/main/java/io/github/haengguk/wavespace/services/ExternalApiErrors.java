package io.github.haengguk.wavespace.services;

import io.github.haengguk.wavespace.exceptions.BusinessException;
import io.github.haengguk.wavespace.exceptions.ErrorCode;
import lombok.extern.slf4j.Slf4j;
import org.springframework.web.client.ResourceAccessException;
import org.springframework.web.client.RestClientException;
import org.springframework.web.client.RestClientResponseException;

@Slf4j
final class ExternalApiErrors {

    private static final String UNAVAILABLE_MESSAGE = "외부 음악 서비스가 일시적으로 응답하지 않습니다. 잠시 후 다시 시도해주세요.";
    private static final String BAD_RESPONSE_MESSAGE = "외부 음악 서비스에서 올바른 응답을 받지 못했습니다.";

    private ExternalApiErrors() {
    }

    // 호출하지 않고도 응답하지 않는 상태임을 아는 경우
    static BusinessException unavailable() {
        return new BusinessException(ErrorCode.EXTERNAL_API_UNAVAILABLE, UNAVAILABLE_MESSAGE);
    }

    // 예외 메시지에는 API 키가 담긴 요청 주소가 들어 있을 수 있어 종류와 상태 코드만 기록한다.
    static BusinessException toBusinessException(String service, RestClientException exception) {
        if (exception instanceof ResourceAccessException) {
            log.warn("{} 호출 실패: 연결 또는 응답 시간 초과", service);
            return unavailable();
        }

        if (exception instanceof RestClientResponseException responseException) {
            int status = responseException.getStatusCode().value();
            log.warn("{} 호출 실패: HTTP {}", service, status);
            // 호출 제한과 할당량 초과는 403, 429, 503으로 내려온다.
            boolean temporary = status == 403 || status == 429 || status == 503;
            return temporary
                    ? unavailable()
                    : new BusinessException(ErrorCode.EXTERNAL_API_ERROR, BAD_RESPONSE_MESSAGE);
        }

        log.warn("{} 호출 실패: 응답 해석 오류 {}", service, exception.getClass().getSimpleName());
        return new BusinessException(ErrorCode.EXTERNAL_API_ERROR, BAD_RESPONSE_MESSAGE);
    }
}
