package io.github.haengguk.wavespace.dto;

import io.github.haengguk.wavespace.models.Album;
import io.github.haengguk.wavespace.models.CatalogStatus;
import io.github.haengguk.wavespace.models.RecordType;

import java.time.LocalDate;
import java.util.List;

// 앨범 행이 아직 없으면 albumId는 null이고 통계는 0
public record AlbumResponseDto(
        Long albumId,
        Long itunesCollectionId,
        String title,
        String artist,
        Long itunesArtistId,
        String imageUrl,
        String genre,
        Integer releaseYear,
        LocalDate releaseDate,
        RecordType recordType,
        Integer trackCount,
        String storeUrl,
        CatalogStatus catalogStatus,
        int reviewCount,
        double averageRating,
        List<AlbumTrackResponseDto> tracks) {

    // 발매일을 아직 못 채운 옛 행은 방금 조회한 iTunes 값(fresh)으로 보충. fresh는 조회 실패 시 null
    public static AlbumResponseDto of(Album album, Album fresh, List<AlbumTrackResponseDto> tracks) {
        LocalDate releaseDate = album.getReleaseDate() == null && fresh != null
                ? fresh.getReleaseDate() : album.getReleaseDate();
        RecordType recordType = album.getRecordType() == null && fresh != null
                ? fresh.getRecordType() : album.getRecordType();
        return new AlbumResponseDto(album.getId(), album.getItunesCollectionId(), album.getTitle(),
                album.getArtist(), album.getItunesArtistId(), album.visibleImageUrl(), album.getGenre(),
                album.getReleaseYear(), releaseDate, recordType, album.getTrackCount(), album.visibleStoreUrl(),
                album.getCatalogStatus(), album.getReviewCount(), album.getAverageRating(), tracks);
    }
}
