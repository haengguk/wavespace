package io.github.haengguk.wavespace.services.setlist;

import io.github.haengguk.wavespace.config.CacheConfig;
import io.github.haengguk.wavespace.exceptions.BusinessException;
import io.github.haengguk.wavespace.exceptions.ErrorCode;
import lombok.extern.slf4j.Slf4j;
import org.springframework.cache.annotation.Cacheable;
import org.springframework.stereotype.Component;
import org.springframework.web.client.ResourceAccessException;
import org.springframework.web.client.RestClientException;
import org.springframework.web.client.RestClientResponseException;

import java.time.LocalDate;
import java.util.Optional;

// 약관상 짧은 캐시 외 보관 금지라 DB에 쓰지 않고 메모리 캐시에만 둠. 실패는 예외로 전달되어 캐시되지 않음
@Slf4j
@Component
public class SetlistFetcher {

    static final String UNAVAILABLE_MESSAGE = "세트리스트를 지금 불러올 수 없습니다. 잠시 후 다시 시도해주세요.";
    private static final String BAD_RESPONSE_MESSAGE = "세트리스트 서비스에서 올바른 응답을 받지 못했습니다.";

    private final SetlistFmClient client;
    private final SetlistCallGuard guard;

    public SetlistFetcher(SetlistFmClient client, SetlistCallGuard guard) {
        this.client = client;
        this.guard = guard;
    }

    @Cacheable(cacheNames = CacheConfig.SETLISTS_BY_ARTIST, key = "#mbid + ':' + #page")
    public SetlistFmResponse.Page artistSetlists(String mbid, int page) {
        acquire();
        try {
            return client.artistSetlists(mbid, page);
        } catch (RestClientException e) {
            throw failure(e);
        }
    }

    @Cacheable(cacheNames = CacheConfig.SETLIST_SEARCH,
            key = "#mbid + ':' + #countryCode + ':' + #year + ':' + #date")
    public SetlistFmResponse.Page searchSetlists(String mbid, String countryCode, Integer year, LocalDate date) {
        acquire();
        try {
            return client.searchSetlists(mbid, countryCode, year, date);
        } catch (RestClientException e) {
            throw failure(e);
        }
    }

    // 없는 세트리스트도 캐시해 같은 ID로 반복 호출하지 않음
    @Cacheable(cacheNames = CacheConfig.SETLIST, key = "#setlistId")
    public Optional<SetlistFmResponse.Setlist> setlist(String setlistId) {
        acquire();
        try {
            return client.setlist(setlistId);
        } catch (RestClientException e) {
            throw failure(e);
        }
    }

    private void acquire() {
        if (!guard.tryAcquire()) {
            throw new BusinessException(ErrorCode.EXTERNAL_API_UNAVAILABLE, UNAVAILABLE_MESSAGE);
        }
    }

    // 예외 메시지에 요청 정보가 담길 수 있어 종류와 상태 코드만 기록. 호출 제한 응답이면 한동안 호출 중단
    private BusinessException failure(RestClientException exception) {
        if (exception instanceof RestClientResponseException response) {
            int status = response.getStatusCode().value();
            log.warn("setlist.fm 호출 실패: HTTP {}", status);
            if (status == 429 || status == 503) {
                guard.pause();
                return new BusinessException(ErrorCode.EXTERNAL_API_UNAVAILABLE, UNAVAILABLE_MESSAGE);
            }
            if (status == 401 || status == 403) {
                log.error("setlist.fm API 키가 거절되었습니다. 키를 확인하세요.");
            }
            return new BusinessException(ErrorCode.EXTERNAL_API_ERROR, BAD_RESPONSE_MESSAGE);
        }
        if (exception instanceof ResourceAccessException) {
            log.warn("setlist.fm 호출 실패: 연결 또는 응답 시간 초과");
            return new BusinessException(ErrorCode.EXTERNAL_API_UNAVAILABLE, UNAVAILABLE_MESSAGE);
        }
        log.warn("setlist.fm 호출 실패: 응답 해석 오류 {}", exception.getClass().getSimpleName());
        return new BusinessException(ErrorCode.EXTERNAL_API_ERROR, BAD_RESPONSE_MESSAGE);
    }
}
