package io.github.haengguk.wavespace.dto;

import io.github.haengguk.wavespace.dto.ItunesResponseDto.ItunesResultDto;

// 리뷰 대상의 대표 미리듣기 한 곡. previewUrl은 바뀔 수 있는 iTunes 주소라 저장하지 않고 조회 결과 그대로 전달
public record PreviewTrackResponseDto(
        Long itunesTrackId,
        String title,
        String artist,
        String imageUrl,
        String previewUrl) {

    public static PreviewTrackResponseDto from(ItunesResultDto track) {
        return new PreviewTrackResponseDto(track.getTrackId(), track.getTrackName(), track.getArtistName(),
                track.getArtworkUrl100(), track.getPreviewUrl());
    }
}
