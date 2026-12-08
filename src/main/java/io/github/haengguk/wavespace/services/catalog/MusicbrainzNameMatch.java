package io.github.haengguk.wavespace.services.catalog;

import io.github.haengguk.wavespace.services.catalog.MusicBrainzClient.ArtistCandidate;

import java.util.Collection;
import java.util.LinkedHashSet;
import java.util.Set;
import java.util.regex.Pattern;

// MusicBrainz 이름 검색 후보를 MBID로 받아들일지 판단. 동명이인을 피하려고 이름·별칭이 정확히 같고
// 음반 묶음 제목이 우리가 아는 곡·앨범의 앨범 제목과 하나 이상 겹쳐야 함
final class MusicbrainzNameMatch {

    // 검색 점수는 질의와의 유사도. 정확히 같은 이름이면 100에 가깝게 나옴
    static final int MIN_SCORE = 90;
    // iTunes가 앨범 이름 뒤에 붙이는 형태 표시
    private static final Pattern ITUNES_FORMAT_SUFFIX = Pattern.compile("\\s+-\\s+(?:ep|single)\\s*$",
            Pattern.CASE_INSENSITIVE);
    // 끝에 붙은 판본 표시. 예: "(Deluxe Edition)", "[Remastered]"
    private static final Pattern TRAILING_BRACKET = Pattern.compile("\\s*[(\\[][^)\\]]*[)\\]]\\s*$");

    private MusicbrainzNameMatch() {
    }

    static boolean sameName(ArtistCandidate candidate, Set<String> normalizedNames) {
        if (candidate.score() < MIN_SCORE) {
            return false;
        }
        if (normalizedNames.contains(ArtistNames.normalize(candidate.name()))) {
            return true;
        }
        return candidate.aliases().stream().map(ArtistNames::normalize).anyMatch(normalizedNames::contains);
    }

    static boolean sharesTitle(Collection<String> releaseGroupTitles, Set<String> normalizedTitles) {
        return releaseGroupTitles.stream().map(MusicbrainzNameMatch::normalizeTitle)
                .anyMatch(title -> !title.isEmpty() && normalizedTitles.contains(title));
    }

    static Set<String> normalizedTitles(Collection<String> titles) {
        Set<String> normalized = new LinkedHashSet<>();
        for (String title : titles) {
            String key = normalizeTitle(title);
            if (!key.isEmpty()) {
                normalized.add(key);
            }
        }
        return normalized;
    }

    static String normalizeTitle(String title) {
        if (title == null) {
            return "";
        }
        String trimmed = ITUNES_FORMAT_SUFFIX.matcher(title).replaceAll("");
        String withoutEdition = TRAILING_BRACKET.matcher(trimmed).replaceAll("");
        // 괄호만으로 된 제목은 판본 표시를 떼지 않은 원래 제목으로
        String key = ArtistNames.normalize(withoutEdition);
        return key.isEmpty() ? ArtistNames.normalize(trimmed) : key;
    }
}
