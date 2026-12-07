package io.github.haengguk.wavespace.services.catalog;

import io.github.haengguk.wavespace.services.catalog.WikimediaClient.CommonsFile;

import java.text.Normalizer;
import java.util.Arrays;
import java.util.Collection;
import java.util.Collections;
import java.util.Comparator;
import java.util.List;
import java.util.Locale;
import java.util.Objects;
import java.util.Optional;
import java.util.Set;
import java.util.regex.Pattern;

// 위키미디어 공용 분류 사진 가운데 머리말 배경으로 쓸 가로 사진 한 장 선별. 외부 호출 없는 점수 계산만
// 분류에는 거리·공연장·지도처럼 아티스트와 관련만 있는 파일도 섞여 있어, 파일 이름에 아티스트 이름이 든 사진만 후보
public final class ArtistBannerSelector {

    static final int MIN_WIDTH = 1000;
    static final int MIN_HEIGHT = 400;
    // 화면 폭 전체 띠(3.5:1 안팎)로 잘리므로 4:3 사진은 인물이 대부분 잘려 후보에서 제외
    static final double MIN_RATIO = 1.35;
    static final double MAX_RATIO = 3.5;
    // 이 비율부터 넓이 가점 최대
    static final double FULL_SCORE_RATIO = 2.0;
    private static final Set<String> PHOTO_MIMES = Set.of("image/jpeg", "image/png");
    private static final Pattern NON_WORD = Pattern.compile("[^\\p{L}\\p{N}]+");
    private static final Pattern EXTENSION = Pattern.compile("\\.[A-Za-z0-9]{2,5}$");
    private static final Pattern LATIN = Pattern.compile("[a-z]");
    // 로고·서명·음반·지도처럼 인물 사진이 아닌 파일. 단어 단위로 비교
    private static final Set<String> NON_PHOTO_WORDS = Set.of("logo", "signature", "autograph", "wordmark", "cover",
            "album", "poster", "ticket", "vinyl", "disc", "flag", "icon", "diagram", "map", "chart", "graph", "plaque",
            "grave", "statue", "mural", "award", "timeline");
    private static final Set<String> STAGE_WORDS = Set.of("concert", "live", "stage", "performing", "performance",
            "festival", "tour", "공연", "무대", "콘서트");
    // 이보다 짧은 라틴 문자 이름(IU 등)은 다른 단어 속에 우연히 들어가므로 단어로만 비교
    private static final int MIN_INFIX_LENGTH = 4;

    private ArtistBannerSelector() {
    }

    // names는 아티스트 이름과 별칭. 점수가 같으면 더 넓은 사진, 그다음 파일 이름 순으로 늘 같은 결과
    public static Optional<CommonsFile> select(List<CommonsFile> candidates, String profileFile, String pageBanner,
            Collection<String> names) {
        List<List<String>> nameWords = names.stream()
                .filter(Objects::nonNull)
                .map(ArtistBannerSelector::words)
                .filter(nameWord -> !nameWord.isEmpty())
                .distinct()
                .toList();
        return candidates.stream()
                .filter(ArtistBannerSelector::isEligible)
                .filter(file -> sameFile(file.fileName(), pageBanner) || namesArtist(file.fileName(), nameWords))
                .max(Comparator.comparingInt((CommonsFile file) -> score(file, profileFile, pageBanner))
                        .thenComparingInt(CommonsFile::width)
                        .thenComparing(CommonsFile::fileName, Comparator.reverseOrder()));
    }

    static boolean isEligible(CommonsFile file) {
        if (!ImageLicensePolicy.isUsable(file.licenseName(), file.author())) {
            return false;
        }
        if (!PHOTO_MIMES.contains(file.mime()) || file.width() < MIN_WIDTH || file.height() < MIN_HEIGHT) {
            return false;
        }
        double ratio = (double) file.width() / file.height();
        return ratio >= MIN_RATIO && ratio <= MAX_RATIO
                && Collections.disjoint(fileWords(file.fileName()), NON_PHOTO_WORDS);
    }

    static int score(CommonsFile file, String profileFile, String pageBanner) {
        int score = 0;
        if (!sameFile(file.fileName(), profileFile)) {
            score += 40;
        }
        if (sameFile(file.fileName(), pageBanner)) {
            score += 35;
        }
        // 넓을수록 띠에서 덜 잘리므로 최소 비율 0점 → 2:1 이상 30점
        double ratio = (double) file.width() / file.height();
        score += (int) Math.round(Math.min(1.0, (ratio - MIN_RATIO) / (FULL_SCORE_RATIO - MIN_RATIO)) * 30);
        if (file.width() >= 1600) {
            score += 20;
        }
        if (!Collections.disjoint(fileWords(file.fileName()), STAGE_WORDS)) {
            score += 10;
        }
        return score;
    }

    // 이름의 단어들이 파일 이름에 같은 순서로 붙어 있거나, 충분히 긴 이름이 띄어쓰기 없이 들어 있으면 일치
    static boolean namesArtist(String fileName, List<List<String>> nameWords) {
        List<String> file = fileWords(fileName);
        String joinedFile = String.join("", file);
        for (List<String> name : nameWords) {
            if (Collections.indexOfSubList(file, name) >= 0) {
                return true;
            }
            String joinedName = String.join("", name);
            boolean infixSafe = joinedName.length() >= MIN_INFIX_LENGTH || !LATIN.matcher(joinedName).find();
            if (infixSafe && joinedName.length() >= 2 && joinedFile.contains(joinedName)) {
                return true;
            }
        }
        return false;
    }

    private static List<String> fileWords(String fileName) {
        return words(EXTENSION.matcher(fileName).replaceFirst(""));
    }

    private static List<String> words(String text) {
        String normalized = Normalizer.normalize(text, Normalizer.Form.NFKC).toLowerCase(Locale.ROOT);
        return Arrays.stream(NON_WORD.split(normalized)).filter(word -> !word.isEmpty()).toList();
    }

    // 위키데이터 값은 밑줄 대신 공백을 쓰고 첫 글자 대소문자가 섞여 들어옴
    private static boolean sameFile(String a, String b) {
        if (a == null || b == null) {
            return false;
        }
        return normalizeName(a).equals(normalizeName(b));
    }

    private static String normalizeName(String name) {
        String spaced = name.replace('_', ' ').trim();
        return spaced.isEmpty() ? spaced : Character.toUpperCase(spaced.charAt(0)) + spaced.substring(1);
    }
}
