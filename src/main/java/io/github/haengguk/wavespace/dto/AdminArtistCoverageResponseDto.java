package io.github.haengguk.wavespace.dto;

import java.time.LocalDateTime;
import java.util.List;

// 아티스트 메타 보유율. 확인 대기는 메타 하나라도 아직 확인 전인 아티스트 수.
// fanartEnabled가 false면 Fanart 키가 없어 수집하지 않고 화면도 Fanart 사진을 쓰지 않음
public record AdminArtistCoverageResponseDto(
        LocalDateTime generatedAt,
        long artists,
        long waiting,
        boolean fanartEnabled,
        List<Coverage> coverage,
        ShownPhoto shownPhoto) {

    public enum Meta {
        PHOTO, BANNER, MBID, FANART, SIMILAR, INFO
    }

    // found + none + pending = artists. none은 확인했지만 없음
    public record Coverage(Meta meta, long found, long none, long pending) {
    }

    // 지금 화면에 보이는 프로필 사진의 출처. 관리자 지정 > Fanart > 위키미디어 순(ArtistMediaResolver와 같은 규칙)
    public record ShownPhoto(long manual, long fanart, long wikimedia, long none) {
    }
}
