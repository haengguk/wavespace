package io.github.haengguk.wavespace.services;

import io.github.haengguk.wavespace.models.Song;

import java.text.Normalizer;
import java.util.Comparator;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Set;
import java.util.TreeSet;
import java.util.regex.Pattern;

// 싱글판과 앨범판처럼 iTunes 곡 번호만 다른 같은 곡을 하나로 묶는다.
final class SongDuplicates {

    private static final Pattern BRACKETED = Pattern.compile("[(\\[{（【].*?[)\\]}）】]");
    // 참여 아티스트를 나누는 구분자. "feat."가 "Feathers" 같은 이름을 자르지 않도록 단어 경계를 둔다.
    private static final Pattern ARTIST_SEPARATOR = Pattern.compile(
            "[,;/&()\\[\\]{}]|\\b(?:feat|ft)\\b\\.?|\\bfeaturing\\b|\\bwith\\b");
    private static final Pattern NON_WORD = Pattern.compile("[^\\p{L}\\p{N}]+");

    // 대표 곡은 리뷰가 많은 쪽이고, 같으면 평균 평점이 높은 쪽, 그다음은 먼저 저장된 쪽이다.
    private static final Comparator<Song> REPRESENTATIVE_FIRST = Comparator
            .comparingInt(Song::getReviewCount).reversed()
            .thenComparing(Comparator.comparingDouble(Song::getAverageRating).reversed())
            .thenComparing(Song::getId, Comparator.nullsLast(Comparator.naturalOrder()));

    // 화면에 보이는 순서(평균 평점, 리뷰 수 순)로 다시 늘어놓는다.
    private static final Comparator<Song> DISPLAY_ORDER = Comparator
            .comparingDouble(Song::getAverageRating).reversed()
            .thenComparing(Comparator.comparingInt(Song::getReviewCount).reversed())
            .thenComparing(Song::getId, Comparator.nullsLast(Comparator.naturalOrder()));

    private SongDuplicates() {
    }

    static List<Song> representatives(List<Song> songs) {
        Map<String, Song> byKey = new LinkedHashMap<>();
        for (Song song : songs) {
            byKey.merge(keyOf(song), song,
                    (current, other) -> REPRESENTATIVE_FIRST.compare(other, current) < 0 ? other : current);
        }
        return byKey.values().stream().sorted(DISPLAY_ORDER).toList();
    }

    static String keyOf(Song song) {
        return keyOf(song.getTitle(), song.getArtist(), song.getId());
    }

    static String keyOf(String title, String artist, Long songId) {
        String normalized = normalize(title);
        if (normalized.isEmpty()) {
            // 제목을 알 수 없는 곡은 서로 같은 곡으로 보지 않는다.
            return "id:" + songId;
        }
        return normalized + "\u0000" + artistKey(artist);
    }

    // 참여 아티스트의 나열 순서와 구분자 표기가 달라도 같은 집합이면 같은 키가 된다.
    static String artistKey(String artist) {
        if (artist == null) {
            return "";
        }
        Set<String> names = artistNames(artist);
        return names.isEmpty() ? normalize(artist) : String.join("|", names);
    }

    // "A & B"처럼 여럿이 함께 낸 곡의 명의에 이 아티스트가 들어 있는지. 이름에 구분자가 든 그룹은 나눈 이름이 모두 있어야 함
    static boolean isArtistIncluded(String credit, String artist) {
        if (credit == null || artist == null) {
            return false;
        }
        Set<String> names = artistNames(artist);
        return !names.isEmpty() && artistNames(credit).containsAll(names);
    }

    private static Set<String> artistNames(String artist) {
        String folded = Normalizer.normalize(artist, Normalizer.Form.NFKC).toLowerCase(Locale.ROOT);
        Set<String> names = new TreeSet<>();
        for (String part : ARTIST_SEPARATOR.split(folded)) {
            String name = NON_WORD.matcher(part).replaceAll("");
            if (!name.isEmpty()) {
                names.add(name);
            }
        }
        return names;
    }

    // 대소문자, 공백, 기호, 괄호 안 부가 표기(예: "(Single Version)")를 무시한다.
    static String normalize(String text) {
        if (text == null) {
            return "";
        }
        String folded = Normalizer.normalize(text, Normalizer.Form.NFKC).toLowerCase(Locale.ROOT);
        String stripped = NON_WORD.matcher(BRACKETED.matcher(folded).replaceAll(" ")).replaceAll("");
        // 제목 전체가 괄호인 곡은 괄호 안을 그대로 쓴다.
        return stripped.isEmpty() ? NON_WORD.matcher(folded).replaceAll("") : stripped;
    }
}
