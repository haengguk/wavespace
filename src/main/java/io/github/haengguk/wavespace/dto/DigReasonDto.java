package io.github.haengguk.wavespace.dto;

import io.github.haengguk.wavespace.models.DigSeedKind;

import java.math.BigDecimal;
import java.util.List;

// 추천 근거. 화면이 소스별 문구를 조립하는 재료이며 실제 DB 근거만 담음
public record DigReasonDto(
        ArtistRef seedArtist,
        DigSeedKind seedKind,
        BigDecimal rating,
        List<UserRef> users,
        int totalUserCount,
        ListRef list,
        String genreLabel) {

    public record ArtistRef(String name, Long itunesArtistId) {
    }

    public record UserRef(Long id, String username, BigDecimal rating) {
    }

    public record ListRef(Long id, String title) {
    }

    public static DigReasonDto ofSeed(ArtistRef seedArtist, DigSeedKind seedKind, BigDecimal rating) {
        return new DigReasonDto(seedArtist, seedKind, rating, List.of(), 0, null, null);
    }

    public static DigReasonDto ofUsers(List<UserRef> users, int totalUserCount) {
        return new DigReasonDto(null, null, null, List.copyOf(users), totalUserCount, null, null);
    }

    public static DigReasonDto ofList(ListRef list) {
        return new DigReasonDto(null, null, null, List.of(), 0, list, null);
    }

    public static DigReasonDto ofGenre(String genreLabel) {
        return new DigReasonDto(null, null, null, List.of(), 0, null, genreLabel);
    }
}
