package io.github.haengguk.wavespace.dto;

import io.github.haengguk.wavespace.models.ArtistImageStatus;
import io.github.haengguk.wavespace.models.ArtistMediaSource;

import java.util.List;

// page는 0부터. 출처가 null이면 아직 사진을 고르지 않았거나 없음
public record AdminArtistPageResponseDto(
        List<Row> items,
        int page,
        int size,
        long totalElements,
        int totalPages) {

    public record Row(
            Long id,
            Long itunesArtistId,
            String name,
            ArtistImageStatus imageStatus,
            ArtistMediaSource imageSource,
            ArtistImageStatus bannerStatus,
            ArtistMediaSource bannerSource,
            ArtistImageStatus fanartStatus,
            boolean hasMusicbrainzId) {
    }
}
