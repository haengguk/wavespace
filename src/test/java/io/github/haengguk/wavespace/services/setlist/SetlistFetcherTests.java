package io.github.haengguk.wavespace.services.setlist;

import io.github.haengguk.wavespace.exceptions.BusinessException;
import io.github.haengguk.wavespace.exceptions.ErrorCode;
import org.junit.jupiter.api.Test;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpStatus;
import org.springframework.web.client.HttpClientErrorException;
import org.springframework.web.client.HttpServerErrorException;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.anyInt;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

class SetlistFetcherTests {

    private final SetlistFmClient client = mock(SetlistFmClient.class);
    private final SetlistCallGuard guard = mock(SetlistCallGuard.class);
    private final SetlistFetcher fetcher = new SetlistFetcher(client, guard);

    @Test
    void 호출_예산이나_간격에_걸리면_외부_호출_없이_일시_장애로_알린다() {
        when(guard.tryAcquire()).thenReturn(false);

        assertThatThrownBy(() -> fetcher.artistSetlists("mbid", 1))
                .isInstanceOfSatisfying(BusinessException.class,
                        e -> assertThat(e.getErrorCode())
                                .isEqualTo(ErrorCode.EXTERNAL_API_UNAVAILABLE));
        verify(client, never()).artistSetlists(anyString(), anyInt());
    }

    @Test
    void 호출_제한_응답을_받으면_한동안_호출을_멈춘다() {
        when(guard.tryAcquire()).thenReturn(true);
        when(client.setlist("6b7372f2")).thenThrow(HttpClientErrorException.create(HttpStatus.TOO_MANY_REQUESTS,
                "Too Many Requests", new HttpHeaders(), new byte[0], null));

        assertThatThrownBy(() -> fetcher.setlist("6b7372f2"))
                .isInstanceOfSatisfying(BusinessException.class,
                        e -> assertThat(e.getErrorCode())
                                .isEqualTo(ErrorCode.EXTERNAL_API_UNAVAILABLE));
        verify(guard).pause();
    }

    @Test
    void 그_밖의_서버_오류는_멈추지_않고_잘못된_응답으로_알린다() {
        when(guard.tryAcquire()).thenReturn(true);
        when(client.setlist("6b7372f2")).thenThrow(HttpServerErrorException.create(
                HttpStatus.INTERNAL_SERVER_ERROR, "error", new HttpHeaders(), new byte[0], null));

        assertThatThrownBy(() -> fetcher.setlist("6b7372f2"))
                .isInstanceOfSatisfying(BusinessException.class,
                        e -> assertThat(e.getErrorCode())
                                .isEqualTo(ErrorCode.EXTERNAL_API_ERROR));
        verify(guard, never()).pause();
    }
}
