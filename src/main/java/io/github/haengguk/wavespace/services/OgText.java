package io.github.haengguk.wavespace.services;

import io.github.haengguk.wavespace.models.Artist;
import io.github.haengguk.wavespace.models.ArtistImageStatus;
import org.springframework.web.util.UriUtils;

import java.nio.charset.StandardCharsets;
import java.time.LocalDate;
import java.time.format.DateTimeFormatter;
import java.util.ArrayList;
import java.util.List;
import java.util.Locale;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

// 링크 미리보기 문구 조립용 순수 함수 모음
final class OgText {

    private static final Pattern WHITESPACE = Pattern.compile("[\\s\\p{Cntrl}]+");
    private static final Pattern APPLE_COVER_SIZE = Pattern.compile("/\\d+x\\d+bb(\\.[A-Za-z0-9]+)$");
    private static final String ELLIPSIS = "…";
    private static final String WIKIMEDIA_FILE_PATH = "https://commons.wikimedia.org/wiki/Special:FilePath/";
    private static final int ARTIST_PHOTO_WIDTH = 600;
    private static final int PHOTO_AUTHOR_LENGTH = 40;
    private static final DateTimeFormatter FULL_DATE = DateTimeFormatter.ofPattern("yyyy.MM.dd");
    private static final DateTimeFormatter MONTH_DAY = DateTimeFormatter.ofPattern("MM.dd");
    static final String SEPARATOR = " · ";

    private OgText() {
    }

    // 줄바꿈·연속 공백을 한 칸으로 줄이고 앞뒤를 정리. null은 빈 문자열
    static String clean(String text) {
        return text == null ? "" : WHITESPACE.matcher(text).replaceAll(" ").trim();
    }

    // 글자 수는 코드 포인트 기준이라 이모지가 중간에 잘리지 않음
    static String truncate(String text, int maxCodePoints) {
        String cleaned = clean(text);
        if (cleaned.codePointCount(0, cleaned.length()) <= maxCodePoints) {
            return cleaned;
        }
        int end = cleaned.offsetByCodePoints(0, maxCodePoints);
        return cleaned.substring(0, end).stripTrailing() + ELLIPSIS;
    }

    static String stars(double average) {
        return "★ " + String.format(Locale.ROOT, "%.1f", average);
    }

    // 평가가 없으면 별점 대신 안내 문구
    static String ratingSummary(int reviewCount, double average) {
        return reviewCount == 0 ? "아직 평가가 없어요" : stars(average) + " (평가 " + reviewCount + ")";
    }

    // Apple CDN의 100x100bb 주소를 600x600bb로 치환. 자체 복사·변형 없이 CDN이 주는 크기만 사용
    static String cover600(String imageUrl) {
        if (imageUrl == null || imageUrl.isBlank()) {
            return null;
        }
        Matcher matcher = APPLE_COVER_SIZE.matcher(imageUrl);
        return matcher.find() ? matcher.replaceFirst("/600x600bb$1") : imageUrl;
    }

    // 빈 조각은 건너뛰고 " · "로 이음
    static String join(String... parts) {
        List<String> kept = new ArrayList<>();
        for (String part : parts) {
            if (part != null && !part.isBlank()) {
                kept.add(part);
            }
        }
        return String.join(SEPARATOR, kept);
    }

    static String date(LocalDate date) {
        return FULL_DATE.format(date);
    }

    // 하루 공연은 날짜 하나, 같은 해면 끝 날짜의 연도 생략
    static String dateRange(LocalDate start, LocalDate end) {
        if (end == null || end.equals(start)) {
            return date(start);
        }
        String last = start.getYear() == end.getYear() ? MONTH_DAY.format(end) : date(end);
        return date(start) + " – " + last;
    }

    static boolean hasPhoto(Artist artist) {
        return artist.getImageStatus() == ArtistImageStatus.FOUND && artist.getImageFile() != null;
    }

    static String photoUrl(Artist artist) {
        return WIKIMEDIA_FILE_PATH + UriUtils.encodePathSegment(artist.getImageFile(), StandardCharsets.UTF_8)
                + "?width=" + ARTIST_PHOTO_WIDTH;
    }

    // 위키미디어 자유 라이선스 사진은 크레딧 표기가 조건이라 사진을 쓰는 미리보기 문구에도 함께 적음
    static String photoCredit(Artist artist) {
        List<String> parts = new ArrayList<>();
        String author = truncate(artist.getImageAuthor(), PHOTO_AUTHOR_LENGTH);
        if (!author.isEmpty()) {
            parts.add(author);
        }
        String license = clean(artist.getImageLicense());
        if (!license.isEmpty()) {
            parts.add(license);
        }
        return parts.isEmpty() ? "" : "사진: " + String.join(SEPARATOR, parts);
    }
}
