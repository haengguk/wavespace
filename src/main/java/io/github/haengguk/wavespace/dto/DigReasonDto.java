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
        String genreLabel,
        LabelRef label,
        ArtistRef viaArtist) {

    public record ArtistRef(String name, Long itunesArtistId) {
    }

    // matchPercent는 취향 이웃 근거일 때만(보는 사람과의 취향 일치)
    public record UserRef(Long id, String username, BigDecimal rating, Integer matchPercent) {

        public UserRef(Long id, String username, BigDecimal rating) {
            this(id, username, rating, null);
        }
    }

    public record ListRef(Long id, String title) {
    }

    // kind는 LABEL(레이블)·DISTRIBUTOR(유통사)
    public record LabelRef(String name, String kind) {
    }

    public static DigReasonDto ofSeed(ArtistRef seedArtist, DigSeedKind seedKind, BigDecimal rating) {
        return new DigReasonDto(seedArtist, seedKind, rating, List.of(), 0, null, null, null, null);
    }

    // 한 다리 건넌 아티스트. via는 시드와 비슷한 아티스트이고, 곡의 아티스트는 그 아티스트와 비슷함
    public static DigReasonDto ofSecondHop(ArtistRef seedArtist, ArtistRef viaArtist) {
        return new DigReasonDto(seedArtist, DigSeedKind.SEED, null, List.of(), 0, null, null, null, viaArtist);
    }

    public static DigReasonDto ofUsers(List<UserRef> users, int totalUserCount) {
        return new DigReasonDto(null, null, null, List.copyOf(users), totalUserCount, null, null, null, null);
    }

    public static DigReasonDto ofList(ListRef list) {
        return new DigReasonDto(null, null, null, List.of(), 0, list, null, null, null);
    }

    public static DigReasonDto ofGenre(String genreLabel) {
        return new DigReasonDto(null, null, null, List.of(), 0, null, genreLabel, null, null);
    }

    // 시드와 같은 레이블·유통사. 별점은 평가에서 온 시드일 때만
    public static DigReasonDto ofSeedLabel(ArtistRef seedArtist, DigSeedKind seedKind, BigDecimal rating,
            LabelRef label) {
        return new DigReasonDto(seedArtist, seedKind, rating, List.of(), 0, null, null, label, null);
    }

    // 아티스트 시드의 대체 출처. 시드를 높게 평가한 사람 가운데 이 곡도 높게 평가한 인원만 담고 누구인지는 담지 않음
    public static DigReasonDto ofSeedFans(ArtistRef seedArtist, int fanCount) {
        return new DigReasonDto(seedArtist, DigSeedKind.SEED, null, List.of(), fanCount, null, null, null, null);
    }

    // 시드와 같은 장르나 하위 장르. 별점은 평가에서 온 시드일 때만
    public static DigReasonDto ofSeedGenre(ArtistRef seedArtist, DigSeedKind seedKind, BigDecimal rating,
            String genreLabel) {
        return new DigReasonDto(seedArtist, seedKind, rating, List.of(), 0, null, genreLabel, null, null);
    }
}
