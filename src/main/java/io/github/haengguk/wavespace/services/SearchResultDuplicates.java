package io.github.haengguk.wavespace.services;

import io.github.haengguk.wavespace.dto.ItunesResponseDto.ItunesResultDto;

import java.text.Normalizer;
import java.util.Comparator;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.regex.Pattern;

// 검색 결과에서 수록 앨범만 다른 같은 곡을 하나로 묶음. 라이브·리마스터처럼 제목 표기가 다른 버전은 따로 남김
public final class SearchResultDuplicates {

    private static final String SONG_KIND = "song";
    private static final String SINGLE_SUFFIX = " - single";
    private static final String CLEANED = "cleaned";

    private static final Pattern NON_WORD = Pattern.compile("[^\\p{L}\\p{N}]+");

    // 리뷰가 달린 항목 우선, 그다음 정규 음반 > 싱글 > 컴필레이션 순. 나머지는 iTunes 관련도 순서 유지
    private static final Comparator<ItunesResultDto> REPRESENTATIVE_FIRST = Comparator
            .comparingInt(ItunesResultDto::getReviewCount).reversed()
            .thenComparing(SearchResultDuplicates::isCompilation)
            .thenComparing(SearchResultDuplicates::isSingle)
            .thenComparing(result -> CLEANED.equalsIgnoreCase(result.getTrackExplicitness()));

    private SearchResultDuplicates() {
    }

    // 뮤직비디오 같은 곡 외 항목은 제외. 묶인 곡은 그룹에서 처음 나온 자리에 대표 하나만 둠
    public static List<ItunesResultDto> representatives(List<ItunesResultDto> results) {
        Map<String, ItunesResultDto> byKey = new LinkedHashMap<>();
        for (ItunesResultDto result : results) {
            if (!isSong(result)) {
                continue;
            }
            byKey.merge(keyOf(result), result,
                    (current, other) -> REPRESENTATIVE_FIRST.compare(other, current) < 0 ? other : current);
        }
        return List.copyOf(byKey.values());
    }

    public static boolean isSong(ItunesResultDto result) {
        return result.getKind() == null || SONG_KIND.equals(result.getKind());
    }

    static String keyOf(ItunesResultDto result) {
        Object id = result.getTrackId() != null ? result.getTrackId() : System.identityHashCode(result);
        return keyOf(result.getTrackName(), result.getArtistName(), id);
    }

    static String keyOf(String trackName, String artistName, Object id) {
        String title = titleKey(trackName);
        // 제목을 알 수 없는 항목은 서로 묶지 않음
        return title.isEmpty() ? "id:" + id : title + "\u0000" + SongDuplicates.artistKey(artistName);
    }

    static String titleKey(String title) {
        if (title == null) {
            return "";
        }
        String folded = Normalizer.normalize(title, Normalizer.Form.NFKC).toLowerCase(Locale.ROOT);
        return NON_WORD.matcher(folded).replaceAll("");
    }

    private static boolean isCompilation(ItunesResultDto result) {
        String collectionArtist = result.getCollectionArtistName();
        return collectionArtist != null && !collectionArtist.equalsIgnoreCase(result.getArtistName());
    }

    private static boolean isSingle(ItunesResultDto result) {
        String collection = result.getCollectionName();
        return collection != null && collection.toLowerCase(Locale.ROOT).endsWith(SINGLE_SUFFIX);
    }
}
