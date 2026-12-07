package io.github.haengguk.wavespace.dto;

import io.github.haengguk.wavespace.models.ListenLater;

import java.time.LocalDateTime;

public record ListenLaterItemResponseDto(MusicTargetResponseDto target, LocalDateTime addedAt) {

    // artistImage는 아티스트 항목일 때 응답에 쓸 사진. 고르는 규칙은 ArtistMediaResolver
    public static ListenLaterItemResponseDto from(ListenLater item, ArtistImageDto artistImage) {
        MusicTargetResponseDto target;
        if (item.getArtist() != null) {
            target = MusicTargetResponseDto.of(item.getArtist(), artistImage);
        } else if (item.getAlbum() != null) {
            target = MusicTargetResponseDto.of(item.getAlbum());
        } else {
            target = MusicTargetResponseDto.of(item.getSong());
        }
        return new ListenLaterItemResponseDto(target, item.getCreatedAt());
    }
}
