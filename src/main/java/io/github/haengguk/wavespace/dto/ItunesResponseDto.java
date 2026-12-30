package io.github.haengguk.wavespace.dto;

import io.github.haengguk.wavespace.models.Album;
import io.github.haengguk.wavespace.models.RecordType;
import io.github.haengguk.wavespace.models.Song;
import io.github.haengguk.wavespace.models.Texts;
import com.fasterxml.jackson.annotation.JsonIgnoreProperties;
import org.springframework.beans.BeanUtils;
import lombok.Data;

import java.net.URI;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.time.format.DateTimeParseException;
import java.util.List;
import java.util.Locale;

@Data
@JsonIgnoreProperties(ignoreUnknown = true)
public class ItunesResponseDto {
    private static final int DEFAULT_RELEASE_YEAR = 2000;

    private int resultCount;
    private List<ItunesResultDto> results;

    @Data
    @JsonIgnoreProperties(ignoreUnknown = true)
    public static class ItunesResultDto {
        private String wrapperType;
        private String kind;
        private Long artistId;
        private Long collectionId;
        private Long trackId;
        private String artistName;
        private String collectionName;
        private String collectionArtistName; // 컴필레이션이면 "Various Artists"처럼 곡 아티스트와 다름
        private String trackName;
        private String trackExplicitness;
        private String collectionExplicitness; // explicit, notExplicit, cleaned(가사를 고친 판)
        private String artworkUrl100; // 100x100 앨범 이미지
        private String previewUrl; // 30초 미리듣기 주소
        private String trackViewUrl; // Apple 스토어 곡 페이지 주소
        private String releaseDate;
        private String primaryGenreName;
        private Long trackTimeMillis;
        private Integer trackNumber;
        private Integer discNumber;
        private Integer trackCount; // 앨범 결과의 수록곡 수
        private String collectionViewUrl; // Apple 스토어 앨범 페이지 주소
        private String copyright; // 앨범 결과의 저작권 표기. 예: "℗ 2021 EMA Recordings, under license to YG PLUS"

        // 내부 DB에서 채우는 통계
        private int reviewCount;
        private double averageRating;

        // 캐시된 검색 결과에 통계를 덮어쓰지 않도록 복사해서 쓴다.
        public ItunesResultDto copy() {
            ItunesResultDto copy = new ItunesResultDto();
            BeanUtils.copyProperties(this, copy);
            return copy;
        }

        // 원문이 열보다 길 수 있어 저장할 값은 여기서 맞춤. 참여 가수를 모두 적은 이름은 255자를 넘기도 함
        public Song toSong() {
            Song song = new Song();
            song.setItunesTrackId(trackId);
            song.setTitle(Texts.limit(trackName, Texts.TEXT_LENGTH));
            song.setArtist(Texts.limit(artistName, Texts.TEXT_LENGTH));
            song.setAlbum(Texts.limit(collectionName, Texts.TEXT_LENGTH));
            song.setImageUrl(Texts.fitUrl(artworkUrl100, Texts.TEXT_LENGTH));
            song.setGenre(primaryGenreName != null ? Texts.limit(primaryGenreName, Texts.TEXT_LENGTH) : "Pop");
            song.setReleaseYear(parseReleaseYear());
            song.setDurationMs(toDurationMs());
            song.setItunesArtistId(artistId);
            song.setItunesCollectionId(collectionId);
            song.setStoreUrl(Texts.fitUrl(trackViewUrl, Texts.URL_LENGTH));
            song.setStoreCountry(storeCountry());
            song.setMetadataCheckedAt(LocalDateTime.now());
            return song;
        }

        public Album toAlbum() {
            Album album = new Album();
            album.setItunesCollectionId(collectionId);
            album.setTitle(Texts.limit(collectionName, Texts.TEXT_LENGTH));
            album.setArtist(Texts.limit(artistName, Texts.TEXT_LENGTH));
            album.setItunesArtistId(artistId);
            album.setImageUrl(Texts.fitUrl(artworkUrl100, Texts.TEXT_LENGTH));
            album.setGenre(Texts.limit(primaryGenreName, Texts.TEXT_LENGTH));
            album.setReleaseYear(releaseDate == null ? null : parseReleaseYear());
            album.setReleaseDate(parseReleaseDate());
            album.setRecordType(RecordType.fromCollectionName(collectionName));
            album.setTrackCount(trackCount);
            album.setStoreUrl(Texts.fitUrl(collectionViewUrl, Texts.URL_LENGTH));
            album.setStoreCountry(countryOf(collectionViewUrl));
            album.setMetadataCheckedAt(LocalDateTime.now());
            return album;
        }

        // 스토어 주소의 첫 경로(music.apple.com/kr/...)가 곡을 가져온 스토어다. 알 수 없으면 null
        public String storeCountry() {
            return countryOf(trackViewUrl);
        }

        private static String countryOf(String storeUrl) {
            if (storeUrl == null) {
                return null;
            }
            try {
                String path = URI.create(storeUrl).getPath();
                String[] segments = path == null ? new String[0] : path.split("/");
                if (segments.length > 1 && segments[1].matches("[A-Za-z]{2}")) {
                    return segments[1].toUpperCase(Locale.ROOT);
                }
            } catch (IllegalArgumentException e) {
                return null;
            }
            return null;
        }

        // 0이나 int 범위를 넘는 값은 잘못된 응답으로 보고 저장하지 않는다.
        private Integer toDurationMs() {
            if (trackTimeMillis == null || trackTimeMillis <= 0 || trackTimeMillis > Integer.MAX_VALUE) {
                return null;
            }
            return trackTimeMillis.intValue();
        }

        // '2026-11-27T08:00:00Z'의 날짜 부분. 시간대 변환 없이 Apple 스토어 표기 날짜 그대로
        private LocalDate parseReleaseDate() {
            if (releaseDate == null || releaseDate.length() < 10) {
                return null;
            }
            try {
                return LocalDate.parse(releaseDate.substring(0, 10));
            } catch (DateTimeParseException e) {
                return null;
            }
        }

        private int parseReleaseYear() {
            if (releaseDate == null || releaseDate.length() < 4) {
                return DEFAULT_RELEASE_YEAR;
            }
            try {
                return Integer.parseInt(releaseDate.substring(0, 4));
            } catch (NumberFormatException e) {
                return DEFAULT_RELEASE_YEAR;
            }
        }
    }
}
