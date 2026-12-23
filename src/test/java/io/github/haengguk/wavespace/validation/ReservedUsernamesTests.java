package io.github.haengguk.wavespace.validation;

import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.ValueSource;

import static org.assertj.core.api.Assertions.assertThat;

class ReservedUsernamesTests {

    @ParameterizedTest
    @ValueSource(strings = {"wavespace", "WaveSpace", "wavespace_official", "wave_space", "wavespace1", "w4vespace",
            "wave1space", "웨이브스페이스공식", "운영자", "진짜운영자", "운영자_1", "wave운영팀", "관리자입니다",
            "admin", "Admin_1", "adm1n", "administrator", "0fficial", "system32", "support", "ME", "help"})
    void 운영자로_보일_수_있는_이름은_쓸_수_없다(String username) {
        assertThat(ReservedUsernames.isReserved(username)).isTrue();
    }

    @ParameterizedTest
    @ValueSource(strings = {"badminton", "haeng_guk_", "waves", "space_rock", "me2", "운영", "melody", "systemic",
            "mountain_1", "새벽라디오"})
    void 평범한_이름은_쓸_수_있다(String username) {
        assertThat(ReservedUsernames.isReserved(username)).isFalse();
    }
}
