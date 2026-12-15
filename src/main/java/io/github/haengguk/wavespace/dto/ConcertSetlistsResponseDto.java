package io.github.haengguk.wavespace.dto;

import java.util.List;

// 공연 기간 안에 열린 연결 아티스트의 세트리스트. enabled는 서버에 setlist.fm 키가 있는지
public record ConcertSetlistsResponseDto(boolean enabled, List<Item> setlists) {

    // artistUrl은 출처 표기용 setlist.fm 아티스트 페이지
    public record Item(ConcertArtistRefDto artist, String artistUrl, SetlistSummaryResponseDto setlist) {
    }

    public static ConcertSetlistsResponseDto disabled() {
        return new ConcertSetlistsResponseDto(false, List.of());
    }
}
