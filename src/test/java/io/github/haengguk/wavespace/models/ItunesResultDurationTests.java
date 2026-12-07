package io.github.haengguk.wavespace.models;

import io.github.haengguk.wavespace.dto.ItunesResponseDto.ItunesResultDto;
import org.junit.jupiter.api.Test;

import static org.assertj.core.api.Assertions.assertThat;

class ItunesResultDurationTests {

    @Test
    void 정상_재생_시간은_곡에_그대로_담긴다() {
        assertThat(resultWith(215_000L).toSong().getDurationMs()).isEqualTo(215_000);
    }

    @Test
    void 값이_없거나_잘못된_재생_시간은_null로_둔다() {
        assertThat(resultWith(null).toSong().getDurationMs()).isNull();
        assertThat(resultWith(0L).toSong().getDurationMs()).isNull();
        assertThat(resultWith(-5L).toSong().getDurationMs()).isNull();
        assertThat(resultWith(Integer.MAX_VALUE + 1L).toSong().getDurationMs()).isNull();
    }

    private ItunesResultDto resultWith(Long trackTimeMillis) {
        ItunesResultDto result = new ItunesResultDto();
        result.setTrackId(1L);
        result.setTrackTimeMillis(trackTimeMillis);
        return result;
    }
}
