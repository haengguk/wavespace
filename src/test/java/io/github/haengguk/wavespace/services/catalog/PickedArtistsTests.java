package io.github.haengguk.wavespace.services.catalog;

import io.github.haengguk.wavespace.services.catalog.PickedArtists.PickedArtist;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.ValueSource;

import java.util.List;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

class PickedArtistsTests {

    private static final String HEADER = "itunes_artist_id,name,domestic";

    // 파일을 잘못 고치면 배포한 서버가 시작하지 못하므로 여기서 먼저 확인
    @Test
    void 저장소의_명단을_적힌_순서대로_읽고_ID는_겹치지_않는다() {
        PickedArtists picked = new PickedArtists();

        assertThat(picked.artists()).hasSizeGreaterThanOrEqualTo(36).startsWith(
                new PickedArtist(1031084591L, "실리카겔", true));
        assertThat(picked.artists()).contains(new PickedArtist(1449884900L, "Black Country, New Road", false));
        assertThat(picked.ids()).hasSameSizeAs(picked.artists());
    }

    @ParameterizedTest
    @ValueSource(strings = {"가수,1,true", "1,가수", "1,,true", "1, ,true", "0,가수,true", "1,가수,yes", "", "7,겹친 ID,false"})
    void 형식이_다르거나_ID가_겹치는_줄이_있으면_읽지_않는다(String line) {
        assertThatThrownBy(() -> PickedArtists.parse(List.of(HEADER, "7,가수,true", line)))
                .isInstanceOf(IllegalStateException.class).hasMessageContaining("3번째 줄");
    }

    @Test
    void 첫_줄이_제목이_아니면_읽지_않는다() {
        assertThatThrownBy(() -> PickedArtists.parse(List.of("7,가수,true"))).isInstanceOf(IllegalStateException.class);
        assertThatThrownBy(() -> PickedArtists.parse(List.of())).isInstanceOf(IllegalStateException.class);
    }
}
