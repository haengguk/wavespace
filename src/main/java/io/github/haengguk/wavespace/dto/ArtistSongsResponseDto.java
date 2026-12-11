package io.github.haengguk.wavespace.dto;

import java.util.List;

// songs는 인기순(iTunes 대표곡 순). partial이면 iTunes 조회가 실패해 저장된 곡만 담김
public record ArtistSongsResponseDto(
        Long itunesArtistId,
        String artistName,
        List<ArtistSongResponseDto> songs,
        boolean partial) {
}
