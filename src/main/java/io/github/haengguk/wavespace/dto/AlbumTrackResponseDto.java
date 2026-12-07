package io.github.haengguk.wavespace.dto;

// 앨범 수록곡 한 줄. 저장된 곡이 아니면 songId는 null이고 통계는 0.
// previewUrl은 바뀔 수 있는 iTunes 30초 미리듣기 주소라 저장하지 않고 조회 결과 그대로 전달
public record AlbumTrackResponseDto(
        Long itunesTrackId,
        Integer trackNumber,
        Integer discNumber,
        String title,
        String artist,
        Integer durationMs,
        String previewUrl,
        Long songId,
        double averageRating,
        int reviewCount) {
}
