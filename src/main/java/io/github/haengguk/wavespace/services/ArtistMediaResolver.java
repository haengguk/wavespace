package io.github.haengguk.wavespace.services;

import io.github.haengguk.wavespace.config.FanartProperties;
import io.github.haengguk.wavespace.dto.ArtistBannerDto;
import io.github.haengguk.wavespace.dto.ArtistImageDto;
import io.github.haengguk.wavespace.models.Artist;
import io.github.haengguk.wavespace.models.ArtistImageStatus;
import io.github.haengguk.wavespace.models.ArtistMediaSource;
import org.springframework.stereotype.Component;

import java.net.URLEncoder;
import java.nio.charset.StandardCharsets;

// 출처별로 따로 저장한 사진 가운데 응답에 쓸 한 장 선택. 관리자 지정 → Fanart.tv → 위키미디어 순
// Fanart.tv 키를 비우면 저장된 Fanart.tv 값은 그대로 두고 응답에서만 제외. 재수집 없이 위키미디어 단독으로 전환
@Component
public class ArtistMediaResolver {

    // 화면(utils/commons.js)과 같은 위키미디어 표준 썸네일 폭
    private static final String COMMONS_FILE_PATH = "https://commons.wikimedia.org/wiki/Special:FilePath/";
    private static final int THUMB_WIDTH = 330;

    private final boolean fanartEnabled;

    public ArtistMediaResolver(FanartProperties properties) {
        this.fanartEnabled = properties.configured();
    }

    public boolean fanartEnabled() {
        return fanartEnabled;
    }

    // 아티스트가 없거나 쓸 사진이 없으면 null
    public ArtistImageDto image(Artist artist) {
        if (artist == null) {
            return null;
        }
        boolean commonsFound = artist.getImageStatus() == ArtistImageStatus.FOUND && artist.getImageFile() != null;
        if (commonsFound && artist.getImageSource() == ArtistMediaSource.MANUAL) {
            return commonsImage(artist);
        }
        if (fanartEnabled && artist.getFanartStatus() == ArtistImageStatus.FOUND && artist.getFanartThumbUrl() != null) {
            return ArtistImageDto.fanart(artist.getFanartThumbUrl());
        }
        return commonsFound ? commonsImage(artist) : null;
    }

    // 주소 하나만 받는 곳(리스트 카드 커버 묶음)용 사진 주소. 위키미디어는 파일 이름으로 썸네일 주소를 만듦
    public String imageUrl(Artist artist) {
        ArtistImageDto image = image(artist);
        if (image == null) {
            return null;
        }
        if (image.url() != null) {
            return image.url();
        }
        String encoded = URLEncoder.encode(image.fileName(), StandardCharsets.UTF_8).replace("+", "%20");
        return COMMONS_FILE_PATH + encoded + "?width=" + THUMB_WIDTH;
    }

    public ArtistBannerDto banner(Artist artist) {
        if (artist == null) {
            return null;
        }
        boolean commonsFound = artist.getBannerStatus() == ArtistImageStatus.FOUND && artist.getBannerFile() != null;
        if (commonsFound && artist.getBannerSource() == ArtistMediaSource.MANUAL) {
            return commonsBanner(artist);
        }
        if (fanartEnabled && artist.getFanartStatus() == ArtistImageStatus.FOUND
                && artist.getFanartBackgroundUrl() != null) {
            return new ArtistBannerDto(ArtistMediaSource.FANART, artist.getFanartBackgroundUrl(), null,
                    Artist.DEFAULT_BANNER_FOCUS_Y, null, null, null);
        }
        return commonsFound ? commonsBanner(artist) : null;
    }

    private static ArtistImageDto commonsImage(Artist artist) {
        return ArtistImageDto.commons(sourceOf(artist.getImageSource()), artist.getImageFile(), artist.getImageAuthor(),
                artist.getImageLicense(), artist.getImageLicenseUrl());
    }

    private static ArtistBannerDto commonsBanner(Artist artist) {
        return new ArtistBannerDto(sourceOf(artist.getBannerSource()), null, artist.getBannerFile(),
                artist.getBannerFocusY(), artist.getBannerAuthor(), artist.getBannerLicense(),
                artist.getBannerLicenseUrl());
    }

    // 출처 칸이 생기기 전 값은 모두 위키미디어
    private static ArtistMediaSource sourceOf(ArtistMediaSource stored) {
        return stored == null ? ArtistMediaSource.WIKIMEDIA : stored;
    }
}
