package io.github.haengguk.wavespace.dto;

import java.time.LocalDate;
import java.util.List;

// 곡명·공연장·투어 이름은 setlist.fm 원문 그대로(약관상 수정·번역 금지). url은 출처 표기용 링크
public record SetlistDetailResponseDto(
        String id,
        LocalDate eventDate,
        ArtistRef artist,
        String venueName,
        String cityName,
        String countryCode,
        String countryName,
        String tourName,
        String info,
        List<SetDto> sets,
        String url) {

    public record ArtistRef(String mbid, String name, String url) {
    }

    // encore가 null이면 본 공연, 1부터 앙코르 순서
    public record SetDto(String name, Integer encore, List<SongDto> songs) {
    }

    // itunesTrackId는 Wavespace에 있는 같은 아티스트·같은 제목의 곡. 없으면 null
    public record SongDto(String name, String info, boolean tape, String coverArtistName, String withArtistName,
            Long itunesTrackId) {
    }
}
