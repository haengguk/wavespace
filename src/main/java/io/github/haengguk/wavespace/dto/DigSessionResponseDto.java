package io.github.haengguk.wavespace.dto;

import io.github.haengguk.wavespace.dto.DigReasonDto.ArtistRef;
import io.github.haengguk.wavespace.models.DigSessionStatus;

import java.util.List;

// genre·familiarity는 직접 고르기(장르 × 친숙도) 자리. 내 취향과 아티스트 시드 세션에서는 null
public record DigSessionResponseDto(
        DigSessionStatus status,
        ArtistRef seedArtist,
        String genre,
        String familiarity,
        List<DigCardDto> cards) {
}
