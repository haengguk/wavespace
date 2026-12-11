package io.github.haengguk.wavespace.dto;

import io.github.haengguk.wavespace.models.TasteMatchStatus;

import java.math.BigDecimal;
import java.util.List;

// 보는 사람과 프로필 주인의 취향 일치. matchPercent·averageGap(별 단위)은 READY일 때만 값이 있음
public record TasteMatchResponseDto(
        TasteMatchStatus status,
        Integer matchPercent,
        int overlapCount,
        BigDecimal averageGap,
        int minOverlap,
        List<ArtistRef> sharedFavorites) {

    // image는 찾은 사진이 없으면 null
    public record ArtistRef(String name, Long itunesArtistId, ArtistImageDto image) {
    }

    public static TasteMatchResponseDto none(int minOverlap) {
        return new TasteMatchResponseDto(TasteMatchStatus.NONE, null, 0, null, minOverlap, List.of());
    }

    public static TasteMatchResponseDto notEnough(int overlapCount, int minOverlap) {
        return new TasteMatchResponseDto(TasteMatchStatus.NOT_ENOUGH, null, overlapCount, null, minOverlap, List.of());
    }

    public static TasteMatchResponseDto ready(int matchPercent, int overlapCount, BigDecimal averageGap,
            int minOverlap, List<ArtistRef> sharedFavorites) {
        return new TasteMatchResponseDto(TasteMatchStatus.READY, matchPercent, overlapCount, averageGap, minOverlap,
                List.copyOf(sharedFavorites));
    }
}
