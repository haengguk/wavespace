package io.github.haengguk.wavespace.services.catalog;

import java.text.Normalizer;
import java.util.Locale;
import java.util.regex.Pattern;

// 공연 출연진과 아티스트 별칭 비교용 정규화. 표기 차이(전각·대소문자·띄어쓰기·문장부호)를 무시
public final class ArtistNames {

    private static final Pattern NON_LETTER_OR_DIGIT = Pattern.compile("[^\\p{L}\\p{N}]+");

    private ArtistNames() {
    }

    public static String normalize(String name) {
        if (name == null) {
            return "";
        }
        String compatible = Normalizer.normalize(name, Normalizer.Form.NFKC).toLowerCase(Locale.ROOT);
        return NON_LETTER_OR_DIGIT.matcher(compatible).replaceAll("");
    }
}
