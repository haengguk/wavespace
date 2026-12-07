package io.github.haengguk.wavespace.dto;

import io.github.haengguk.wavespace.models.Artist;
import io.github.haengguk.wavespace.models.ArtistImageStatus;
import io.github.haengguk.wavespace.models.ArtistMediaSource;

import java.time.LocalDateTime;

// 출처별로 저장된 값과 지금 화면에 실제로 나가는 사진(shownImage·shownBanner)을 함께 보여 줌
public record AdminArtistDetailResponseDto(
        Long id,
        Long itunesArtistId,
        String name,
        String wikidataId,
        String musicbrainzId,
        Photo photo,
        Banner banner,
        Fanart fanart,
        ArtistImageDto shownImage,
        ArtistBannerDto shownBanner) {

    // 위키미디어 자동 수집 또는 관리자 지정 프로필 사진
    public record Photo(ArtistImageStatus status, ArtistMediaSource source, String fileName, String author,
            String license, String licenseUrl, Integer width, Integer height, LocalDateTime checkedAt) {
    }

    public record Banner(ArtistImageStatus status, ArtistMediaSource source, String fileName, String author,
            String license, String licenseUrl, int focusY, LocalDateTime checkedAt) {
    }

    // 키가 꺼져 있으면 값이 있어도 shown 쪽에는 나오지 않음
    public record Fanart(ArtistImageStatus status, String thumbUrl, String backgroundUrl, LocalDateTime checkedAt,
            boolean enabled) {
    }

    public static AdminArtistDetailResponseDto of(Artist artist, ArtistImageDto shownImage, ArtistBannerDto shownBanner,
            boolean fanartEnabled) {
        return new AdminArtistDetailResponseDto(artist.getId(), artist.getItunesArtistId(), artist.getName(),
                artist.getWikidataId(), artist.getMusicbrainzId(),
                new Photo(artist.getImageStatus(), artist.getImageSource(), artist.getImageFile(),
                        artist.getImageAuthor(), artist.getImageLicense(), artist.getImageLicenseUrl(),
                        artist.getImageWidth(), artist.getImageHeight(), artist.getImageCheckedAt()),
                new Banner(artist.getBannerStatus(), artist.getBannerSource(), artist.getBannerFile(),
                        artist.getBannerAuthor(), artist.getBannerLicense(), artist.getBannerLicenseUrl(),
                        artist.getBannerFocusY(), artist.getBannerCheckedAt()),
                new Fanart(artist.getFanartStatus(), artist.getFanartThumbUrl(), artist.getFanartBackgroundUrl(),
                        artist.getFanartCheckedAt(), fanartEnabled),
                shownImage, shownBanner);
    }
}
