package io.github.haengguk.wavespace.dto;

// iTunes 번호로 찾은 아티스트 사진. 사진이 없는 아티스트는 빠짐
public record ArtistPhotoResponseDto(Long itunesArtistId, ArtistImageDto image) {
}
