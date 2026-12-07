package io.github.haengguk.wavespace.dto;

// 커뮤니티에서 요즘 이야기되는 곡. 기간 안에 곡을 첨부해 글을 쓴 사람 수와 글 수
public record RecommendedSongResponseDto(
        Long songId,
        Long itunesTrackId,
        String title,
        String artist,
        String imageUrl,
        long authorCount,
        long postCount) {
}
