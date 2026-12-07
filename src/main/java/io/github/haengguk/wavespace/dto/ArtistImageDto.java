package io.github.haengguk.wavespace.dto;

import io.github.haengguk.wavespace.models.ArtistMediaSource;

// 아티스트 프로필 사진. FANART는 url만, WIKIMEDIA·MANUAL은 공용 파일 이름과 크레딧만 채움
// 위키미디어 주소는 화면이 파일 이름으로 만들고, 사진을 쓰는 곳은 출처에 맞는 크레딧을 함께 표기
public record ArtistImageDto(ArtistMediaSource source, String url, String fileName, String author, String license,
        String licenseUrl) {

    public static ArtistImageDto fanart(String url) {
        return new ArtistImageDto(ArtistMediaSource.FANART, url, null, null, null, null);
    }

    public static ArtistImageDto commons(ArtistMediaSource source, String fileName, String author, String license,
            String licenseUrl) {
        return new ArtistImageDto(source, null, fileName, author, license, licenseUrl);
    }
}
