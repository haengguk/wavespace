package io.github.haengguk.wavespace.services;

import io.github.haengguk.wavespace.models.AppleSubgenre;
import io.github.haengguk.wavespace.models.PreferredGenre;
import io.github.haengguk.wavespace.repositories.DigCandidateRepository.GenreCount;

import java.util.ArrayList;
import java.util.Collections;
import java.util.Comparator;
import java.util.EnumSet;
import java.util.LinkedHashMap;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Optional;
import java.util.Set;
import java.util.stream.Collectors;

// 아티스트의 주요 장르. 힙합이면 Hip-Hop/Rap·Korean Hip-Hop처럼 한 갈래의 이름을 묶어 곡 수를 더하고, 곡이 많은 갈래부터
record SeedGenres(List<Family> families) {

    // 갈래 하나. key는 선호 장르 코드(없으면 소문자 장르명), names는 시드 곡에 실제로 붙은 iTunes 장르명
    record Family(String key, List<String> names, int songs) {
    }

    // 국내 곡 대부분에 붙어 음악이 닮았다는 근거가 되지 못하는 장르. 뚜렷한 장르의 곡이 이 비율(1/4)을 넘으면 뺌.
    // 드라마 OST를 몇 곡 부른 가수를 다른 OST와 잇지 않도록 사운드트랙도 함께
    private static final Set<PreferredGenre> VAGUE = EnumSet.of(PreferredGenre.KPOP, PreferredGenre.SOUNDTRACK);
    // 아이돌의 해외 발매 곡에 흔해 뚜렷한 장르로 세지 않음
    private static final Set<PreferredGenre> NOT_DISTINCT = EnumSet.of(PreferredGenre.KPOP, PreferredGenre.SOUNDTRACK,
            PreferredGenre.POP, PreferredGenre.BALLAD);
    private static final int DISTINCT_SHARE = 4;
    // 한두 곡에만 붙은 장르는 제외. 가장 많은 갈래의 1/4 이상만
    private static final int MINOR_SHARE = 4;
    // 장르마다 곡을 조회하므로 갈래 수 제한
    private static final int MAX_FAMILIES = 3;

    static SeedGenres of(List<GenreCount> genres) {
        Map<String, List<GenreCount>> byFamily = new LinkedHashMap<>();
        Map<String, PreferredGenre> preferred = new LinkedHashMap<>();
        int total = 0;
        int distinct = 0;
        for (GenreCount genre : genres) {
            Optional<AppleSubgenre> subgenre = AppleSubgenre.findByItunesName(genre.genre());
            Optional<PreferredGenre> group = DigCandidateFinder.genreGroup(genre.genre())
                    .or(() -> subgenre.map(AppleSubgenre::getPreferredGenre));
            String key = group.map(PreferredGenre::name).orElseGet(() -> genre.genre().toLowerCase(Locale.ROOT));
            byFamily.computeIfAbsent(key, ignored -> new ArrayList<>()).add(genre);
            group.ifPresent(value -> preferred.put(key, value));
            total += genre.songs();
            if (group.map(value -> !NOT_DISTINCT.contains(value)).orElse(subgenre.isPresent())) {
                distinct += genre.songs();
            }
        }
        if (distinct * DISTINCT_SHARE > total) {
            byFamily.keySet().removeIf(key -> VAGUE.contains(preferred.get(key)));
        }

        List<Family> families = byFamily.entrySet().stream()
                .map(entry -> new Family(entry.getKey(), entry.getValue().stream().map(GenreCount::genre).toList(),
                        entry.getValue().stream().mapToInt(GenreCount::songs).sum()))
                .sorted(Comparator.comparingInt(Family::songs).reversed())
                .toList();
        return new SeedGenres(families.stream()
                .filter(family -> family.songs() * MINOR_SHARE >= families.get(0).songs())
                .limit(MAX_FAMILIES)
                .toList());
    }

    SeedGenres main() {
        return new SeedGenres(families.stream().limit(1).toList());
    }

    // 주요 갈래가 하나라도 같은지. 어느 한쪽의 장르를 모르면 다르다고 볼 근거가 없어 같은 것으로 봄.
    // iTunes가 같은 밴드에도 섞어 붙이는 록과 얼터너티브/인디는 한 갈래로 봄
    boolean overlaps(SeedGenres other) {
        return families.isEmpty() || other.families.isEmpty() || !Collections.disjoint(keys(), other.keys());
    }

    private Set<String> keys() {
        return families.stream()
                .map(family -> family.key().equals(PreferredGenre.ALTERNATIVE.name()) ? PreferredGenre.ROCK.name()
                        : family.key())
                .collect(Collectors.toSet());
    }

    // 시드 곡에 붙은 이름 그대로(소문자). 예: indie rock
    Set<String> exactNames() {
        Set<String> names = new LinkedHashSet<>();
        families.forEach(family -> family.names().forEach(name -> names.add(name.toLowerCase(Locale.ROOT))));
        return names;
    }

    // 같은 선호 장르로 묶이는 이름까지(소문자). 예: indie rock이면 alternative, korean indie도
    Set<String> groupNames() {
        Set<String> names = new LinkedHashSet<>(exactNames());
        families.forEach(family -> family.names().forEach(name -> names.addAll(DigCandidateFinder.genreNames(name))));
        return names;
    }
}
