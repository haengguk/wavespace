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

    // itunesArtistId는 같은 이름의 다른 아티스트와 섞이지 않게 여는 아티스트 화면 링크용. 연결된 아티스트가 없으면 null
    public record ArtistRef(String mbid, String name, String url, Long itunesArtistId) {
    }

    // encore가 null이면 본 공연, 1부터 앙코르 순서
    public record SetDto(String name, Integer encore, List<SongDto> songs) {
    }

    // itunesTrackId부터는 같은 아티스트·같은 제목으로 찾은 곡의 값. 못 찾으면 null이고 평가 수는 0.
    // previewUrl은 바뀔 수 있는 iTunes 주소라 저장하지 않고 그대로 전달. 곡은 찾았는데 없으면 화면이 누를 때 조회
    public record SongDto(String name, String info, boolean tape, String coverArtistName, String withArtistName,
            Long itunesTrackId, String imageUrl, String previewUrl, double averageRating, int reviewCount) {
    }
}
