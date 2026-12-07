package io.github.haengguk.wavespace.dto;

import java.util.List;

// enabled: 서버에 setlist.fm 키가 있는지. linked: 아티스트의 MusicBrainz ID를 아는지
public record ArtistSetlistsResponseDto(
        boolean enabled,
        boolean linked,
        int page,
        int totalPages,
        int total,
        String artistUrl,
        List<SetlistSummaryResponseDto> setlists) {

    public static ArtistSetlistsResponseDto disabled() {
        return new ArtistSetlistsResponseDto(false, false, 1, 0, 0, null, List.of());
    }

    public static ArtistSetlistsResponseDto unlinked(int page) {
        return new ArtistSetlistsResponseDto(true, false, page, 0, 0, null, List.of());
    }
}
