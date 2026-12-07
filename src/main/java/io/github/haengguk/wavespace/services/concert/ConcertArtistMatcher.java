package io.github.haengguk.wavespace.services.concert;

import io.github.haengguk.wavespace.dto.MatchableAlias;
import io.github.haengguk.wavespace.models.ArtistAliasSource;
import io.github.haengguk.wavespace.models.ConcertArtistStatus;
import io.github.haengguk.wavespace.models.ConcertMatchSource;
import io.github.haengguk.wavespace.services.catalog.ArtistNames;

import java.text.Normalizer;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.LinkedHashMap;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Set;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

// KOPIS에는 아티스트 ID가 없어 공연명과 출연진 원문을 별칭과 비교. 틀린 연결이 빠진 연결보다 나쁘므로
// 확신할 수 있는 경우만 CONFIRMED, 나머지는 화면에 안 보이는 SUGGESTED
public final class ConcertArtistMatcher {

    public record Decision(long artistId, ConcertArtistStatus status, ConcertMatchSource source, String alias) {
    }

    // 강함: 이것 하나로 확정 가능한 근거. 약함: 후보로만 남기는 근거
    private record Hit(MatchableAlias alias, ConcertMatchSource source, boolean strong, int start, int end) {

        int length() {
            return end - start;
        }
    }

    private static final Pattern CAST_SEPARATOR = Pattern.compile("[,，/、]");
    // "정은지 등", "김종국 외", "김종국 외 3명"
    private static final Pattern TRAILING_ETC = Pattern.compile("\\s*(외(\\s*\\d+\\s*(명|인|팀))?|등)$");
    private static final Pattern PARENTHESIZED = Pattern.compile("\\(([^()]*)\\)");
    private static final Pattern WORD_SEPARATOR = Pattern.compile("[^\\p{L}\\p{N}]+");
    private static final Pattern HANGUL_ONLY = Pattern.compile("^[\\uAC00-\\uD7A3]+$");
    // 공연명에서 별칭 하나가 걸쳐 있을 수 있는 최대 단어 수
    private static final int MAX_WORDS_PER_ALIAS = 8;
    // 공연명을 주제·부제 구간으로 나누는 기호. "루아멜 연말 단독 공연, Journey: Oasis"는 세 구간
    private static final Pattern TITLE_SEGMENT_SEPARATOR =
            Pattern.compile("[,，:：|\\[\\]()<>《》「」『』〈〉]|\\s[-–—~]\\s");
    private static final String SOLO_MARK = "단독";
    // 공연명의 이름이 출연자가 아니라 기리는 대상인 공연
    private static final Pattern TRIBUTE_WORD = Pattern.compile("tribute|homage|hommage|.*(트리뷰트|헌정|오마주).*");

    private ConcertArtistMatcher() {
    }

    public static List<Decision> match(String title, String castText, ArtistAliasIndex index) {
        List<Hit> hits = new ArrayList<>();
        hits.addAll(castHits(castText, index));
        hits.addAll(withoutContainedHits(titleHits(title, index)));

        Map<Long, List<Hit>> byArtist = new LinkedHashMap<>();
        for (Hit hit : hits) {
            byArtist.computeIfAbsent(hit.alias().artistId(), key -> new ArrayList<>()).add(hit);
        }
        List<Decision> decisions = new ArrayList<>();
        for (Map.Entry<Long, List<Hit>> entry : byArtist.entrySet()) {
            decisions.add(decide(entry.getKey(), entry.getValue(), index));
        }
        return decisions;
    }

    // 확정 근거가 있으면 그 근거를, 없으면 가장 앞선 후보 근거를 기록. 출연진 일치를 공연명보다 우선
    private static Decision decide(long artistId, List<Hit> hits, ArtistAliasIndex index) {
        Comparator<Hit> castFirst = Comparator.comparing(hit -> hit.source() == ConcertMatchSource.CAST ? 0 : 1);
        Hit deciding = hits.stream()
                .filter(hit -> hit.strong() && index.unambiguous(hit.alias().normalized()))
                .min(castFirst)
                .orElse(null);
        if (deciding != null) {
            return new Decision(artistId, ConcertArtistStatus.CONFIRMED, deciding.source(), deciding.alias().alias());
        }
        // 약한 근거라도 출연진과 공연명에서 서로 다른 이름이 같은 아티스트를 가리키면 확정("거미 콘서트" + 출연진 "박지연").
        // 같은 본명이 양쪽에 걸린 경우("박진영 콘서트" + 출연진 "박진영")는 동명이인일 수 있어 제외
        for (Hit castHit : unambiguous(hits, ConcertMatchSource.CAST, index)) {
            boolean otherNameInTitle = unambiguous(hits, ConcertMatchSource.TITLE, index).stream()
                    .anyMatch(titleHit -> !titleHit.alias().normalized().equals(castHit.alias().normalized()));
            if (otherNameInTitle) {
                return new Decision(artistId, ConcertArtistStatus.CONFIRMED, ConcertMatchSource.CAST,
                        castHit.alias().alias());
            }
        }
        Hit first = hits.stream().min(castFirst).orElseThrow();
        return new Decision(artistId, ConcertArtistStatus.SUGGESTED, first.source(), first.alias().alias());
    }

    private static List<Hit> unambiguous(List<Hit> hits, ConcertMatchSource source, ArtistAliasIndex index) {
        return hits.stream()
                .filter(hit -> hit.source() == source && index.unambiguous(hit.alias().normalized()))
                .toList();
    }

    // 출연진 항목과 별칭이 정확히 같을 때. 위키데이터 별칭에는 본명·소속사·잘못된 값까지 섞여 있고(신효섭, JYPn)
    // KOPIS 출연진도 본명으로 적는 경우가 많아(GUMMY → 박지연), 위키데이터 별칭만 맞으면 약한 근거
    static List<Hit> castHits(String castText, ArtistAliasIndex index) {
        List<Hit> hits = new ArrayList<>();
        for (String token : castTokens(castText)) {
            for (MatchableAlias alias : index.find(token)) {
                boolean strong = alias.source() != ArtistAliasSource.WIKIDATA_ALIAS;
                hits.add(new Hit(alias, ConcertMatchSource.CAST, strong, -1, -1));
            }
        }
        return hits;
    }

    static List<String> castTokens(String castText) {
        if (castText == null || castText.isBlank()) {
            return List.of();
        }
        Set<String> tokens = new LinkedHashSet<>();
        for (String raw : CAST_SEPARATOR.split(castText)) {
            String token = TRAILING_ETC.matcher(raw.strip()).replaceAll("");
            addNormalized(tokens, token);
            // "이수(엠씨더맥스)"처럼 괄호로 다른 이름을 덧붙인 경우 양쪽 모두
            Matcher parenthesized = PARENTHESIZED.matcher(token);
            if (parenthesized.find()) {
                addNormalized(tokens, PARENTHESIZED.matcher(token).replaceAll(" "));
                parenthesized.reset();
                while (parenthesized.find()) {
                    addNormalized(tokens, parenthesized.group(1));
                }
            }
        }
        return List.copyOf(tokens);
    }

    private static void addNormalized(Set<String> tokens, String value) {
        String normalized = ArtistNames.normalize(value);
        if (!normalized.isEmpty()) {
            tokens.add(normalized);
        }
    }

    // 공연명을 단어로 나눠 이어 붙인 구간이 별칭과 같은지 확인. "Silica Gel"과 "SilicaGel" 모두 걸림.
    // 한글 별칭은 띄어 쓰지 않은 공연명("실리카겔단독공연")과 조사("아이유의")를 위해 단어 앞부분 일치도 허용.
    // 단독 공연은 "단독"이 든 구간의 이름만, 헌정 공연은 어떤 이름도 공연명만으로는 확정하지 않음
    static List<Hit> titleHits(String title, ArtistAliasIndex index) {
        List<String> words = new ArrayList<>();
        List<Integer> segmentOf = new ArrayList<>();
        Set<Integer> soloSegments = new LinkedHashSet<>();
        boolean tribute = false;
        List<String> segments = title == null ? List.of() : List.of(TITLE_SEGMENT_SEPARATOR.split(title));
        for (int segment = 0; segment < segments.size(); segment++) {
            for (String word : words(segments.get(segment))) {
                words.add(word);
                segmentOf.add(segment);
                if (word.contains(SOLO_MARK)) {
                    soloSegments.add(segment);
                }
                tribute |= TRIBUTE_WORD.matcher(word).matches();
            }
        }
        List<Hit> hits = new ArrayList<>();
        int[] offsets = new int[words.size()];
        for (int i = 0, offset = 0; i < words.size(); offset += words.get(i).length(), i++) {
            offsets[i] = offset;
        }
        for (int i = 0; i < words.size(); i++) {
            StringBuilder run = new StringBuilder();
            boolean inSoloSegment = false;
            for (int j = i; j < words.size() && j < i + MAX_WORDS_PER_ALIAS; j++) {
                int before = run.length();
                if (before >= index.maxLength()) {
                    break;
                }
                run.append(words.get(j));
                inSoloSegment |= soloSegments.contains(segmentOf.get(j));
                boolean confirmable = !tribute && (soloSegments.isEmpty() || inSoloSegment);
                String joined = run.toString();
                for (MatchableAlias alias : index.find(joined)) {
                    addTitleHit(hits, alias, true, confirmable, offsets[i], joined.length());
                }
                for (int end = Math.max(before + 1, 2); end < joined.length(); end++) {
                    String prefix = joined.substring(0, end);
                    if (!HANGUL_ONLY.matcher(prefix).matches()) {
                        continue;
                    }
                    for (MatchableAlias alias : index.find(prefix)) {
                        addTitleHit(hits, alias, false, confirmable, offsets[i], end);
                    }
                }
            }
        }
        return hits;
    }

    // 2자 이하는 우연히 겹치기 쉬워 단어 전체가 같을 때만 후보. 3자는 한 단어로 있을 때만 확정.
    // 위키데이터 별칭은 "Junior"처럼 다른 그룹 이름에 걸리기 쉬워 길이와 상관없이 후보
    private static void addTitleHit(List<Hit> hits, MatchableAlias alias, boolean wholeWords, boolean confirmable,
            int start, int length) {
        int aliasLength = length(alias.normalized());
        if (aliasLength <= 1 || (aliasLength == 2 && !wholeWords)) {
            return;
        }
        boolean strong = confirmable && alias.source() != ArtistAliasSource.WIKIDATA_ALIAS
                && (aliasLength >= 4 || (aliasLength == 3 && wholeWords));
        hits.add(new Hit(alias, ConcertMatchSource.TITLE, strong, start, start + length));
    }

    // "장기하와 얼굴들" 안의 "장기하"처럼 다른 아티스트의 더 긴 별칭 안에 든 짧은 별칭은 버림
    private static List<Hit> withoutContainedHits(List<Hit> hits) {
        List<Hit> kept = new ArrayList<>();
        for (Hit hit : hits) {
            boolean contained = hits.stream().anyMatch(other -> other.alias().artistId() != hit.alias().artistId()
                    && other.length() > hit.length()
                    && other.start() <= hit.start() && hit.end() <= other.end());
            if (!contained) {
                kept.add(hit);
            }
        }
        return kept;
    }

    static List<String> words(String title) {
        if (title == null) {
            return List.of();
        }
        String compatible = Normalizer.normalize(title, Normalizer.Form.NFKC).toLowerCase(Locale.ROOT);
        List<String> words = new ArrayList<>();
        for (String word : WORD_SEPARATOR.split(compatible)) {
            if (!word.isEmpty()) {
                words.add(word);
            }
        }
        return words;
    }

    private static int length(String value) {
        return value.codePointCount(0, value.length());
    }
}
