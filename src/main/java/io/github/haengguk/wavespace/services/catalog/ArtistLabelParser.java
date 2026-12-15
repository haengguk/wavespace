package io.github.haengguk.wavespace.services.catalog;

import java.util.ArrayList;
import java.util.Collection;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.regex.Pattern;

// iTunes 앨범 저작권 표기에서 레이블과 유통사 이름 추출.
// 예: "℗ 2021 EMA Recordings, under license to YG PLUS" → 레이블 EMA Recordings, 유통사 YG PLUS
public final class ArtistLabelParser {

    public enum Kind {
        LABEL,
        DISTRIBUTOR
    }

    public record ParsedLabel(Kind kind, String name, String normalized) {
    }

    // DB 컬럼 길이
    private static final int NAME_LIMIT = 255;
    private static final Pattern SYMBOLS = Pattern.compile("[℗©®]|\\(p\\)|\\(c\\)", Pattern.CASE_INSENSITIVE);
    // 연도와 연도 범위. 예: 2019, 2010-2012
    private static final Pattern YEARS = Pattern.compile("\\b(?:19|20)\\d{2}(?:\\s*[-–]\\s*(?:19|20)?\\d{2})?\\b");
    private static final Pattern BOILERPLATE = Pattern.compile(
            "\\bthis compilation\\b|\\ball rights reserved\\b\\.?", Pattern.CASE_INSENSITIVE);
    // 앞이 권리자(레이블), 뒤가 유통사
    private static final Pattern DISTRIBUTION = Pattern.compile(
            ",?\\s*\\b(?:under\\s+(?:an?\\s+)?(?:exclusive\\s+)?licen[cs]es?\\s+to|distributed\\s+by|marketed\\s+by)\\b\\s*",
            Pattern.CASE_INSENSITIVE);
    // 공동 권리자 구분. 예: "Damnably / Beach Town Music", "Damnably & Say Sue Me". 이름 안의 "&"는 앞뒤 공백이 없어 유지
    private static final Pattern JOINT_HOLDERS = Pattern.compile(",|/|\\s+&\\s+");
    // 쉼표로 나눌 때 떨어져 나오는 회사 형태 꼬리
    private static final Set<String> CORPORATE_SUFFIXES = Set.of("inc", "ltd", "llc", "co", "corp", "corporation",
            "limited", "gmbh", "sa", "ltda", "plc", "bv", "ag");

    private ArtistLabelParser() {
    }

    // 여러 앨범의 표기를 합쳐 이름마다 하나. 아티스트 자신의 이름으로 낸 자체 발매는 레이블로 보지 않음
    public static List<ParsedLabel> parseAll(Collection<String> copyrights, String artistName) {
        String self = ArtistNames.normalize(artistName);
        Map<String, ParsedLabel> labels = new LinkedHashMap<>();
        for (String copyright : copyrights) {
            for (ParsedLabel label : parse(copyright)) {
                if (!label.normalized().equals(self)) {
                    labels.putIfAbsent(label.kind() + ":" + label.normalized(), label);
                }
            }
        }
        return List.copyOf(labels.values());
    }

    static List<ParsedLabel> parse(String copyright) {
        if (copyright == null || copyright.isBlank()) {
            return List.of();
        }
        String text = SYMBOLS.matcher(copyright).replaceAll(" ");
        text = YEARS.matcher(text).replaceAll(" ");
        text = BOILERPLATE.matcher(text).replaceAll(" ");
        String[] parts = DISTRIBUTION.split(text, 2);
        List<ParsedLabel> labels = new ArrayList<>(names(parts[0], Kind.LABEL));
        if (parts.length > 1) {
            labels.addAll(names(parts[1], Kind.DISTRIBUTOR));
        }
        return labels;
    }

    private static List<ParsedLabel> names(String part, Kind kind) {
        List<ParsedLabel> names = new ArrayList<>();
        for (String token : JOINT_HOLDERS.split(part)) {
            String name = token.strip().replaceAll("\\s+", " ").replaceAll("[.;:]+$", "").strip();
            String normalized = ArtistNames.normalize(name);
            if (normalized.isEmpty() || normalized.chars().allMatch(Character::isDigit)
                    || CORPORATE_SUFFIXES.contains(normalized)) {
                continue;
            }
            names.add(new ParsedLabel(kind, cut(name), cut(normalized)));
        }
        return names;
    }

    private static String cut(String value) {
        return value.length() <= NAME_LIMIT ? value : value.substring(0, NAME_LIMIT);
    }
}
