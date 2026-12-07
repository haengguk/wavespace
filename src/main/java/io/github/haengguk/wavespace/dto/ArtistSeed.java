package io.github.haengguk.wavespace.dto;

// 곡에는 있지만 artists에 아직 없는 아티스트
public record ArtistSeed(Long itunesArtistId, String name) {
}
