package io.github.haengguk.wavespace.services.catalog;

import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.core.io.ClassPathResource;
import org.springframework.stereotype.Component;

import java.io.IOException;
import java.io.UncheckedIOException;
import java.nio.charset.StandardCharsets;
import java.util.ArrayList;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Set;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

// 직접 고른 아티스트 명단. 인기곡 피드와 위키데이터에 잘 나오지 않는 팀용. 동명이인이 많아 iTunes ID로 적고,
// 이름은 파일을 읽는 사람을 위한 값
@Component
public class PickedArtists {

    static final String RESOURCE = "catalog/picked-artists.csv";
    private static final String HEADER = "itunes_artist_id,name,domestic";
    // 이름에 쉼표가 들어갈 수 있어 첫 쉼표와 마지막 쉼표로 나눔. 예: Black Country, New Road
    private static final Pattern ROW = Pattern.compile("([1-9]\\d{0,17}),(.*\\S.*),(true|false)");

    public record PickedArtist(long itunesArtistId, String name, boolean domestic) {
    }

    private final List<PickedArtist> artists;
    private final Set<Long> ids;

    @Autowired
    public PickedArtists() {
        this(parse(readLines()));
    }

    PickedArtists(List<PickedArtist> artists) {
        this.artists = List.copyOf(artists);
        this.ids = Set.copyOf(artists.stream().map(PickedArtist::itunesArtistId).toList());
    }

    // 파일에 적힌 순서
    public List<PickedArtist> artists() {
        return artists;
    }

    public Set<Long> ids() {
        return ids;
    }

    // 잘못 적은 줄을 조용히 건너뛰면 그 팀만 빠진 것을 알 수 없어 시작할 때 실패
    static List<PickedArtist> parse(List<String> lines) {
        if (lines.isEmpty() || !lines.get(0).equals(HEADER)) {
            throw new IllegalStateException(RESOURCE + ": 첫 줄은 " + HEADER + "이어야 합니다.");
        }
        List<PickedArtist> artists = new ArrayList<>();
        Set<Long> seen = new LinkedHashSet<>();
        for (int index = 1; index < lines.size(); index++) {
            Matcher row = ROW.matcher(lines.get(index));
            if (!row.matches() || !seen.add(Long.valueOf(row.group(1)))) {
                throw new IllegalStateException(RESOURCE + ": " + (index + 1) + "번째 줄의 형식이 다르거나 ID가 겹칩니다.");
            }
            artists.add(new PickedArtist(Long.parseLong(row.group(1)), row.group(2).trim(),
                    Boolean.parseBoolean(row.group(3))));
        }
        return artists;
    }

    private static List<String> readLines() {
        try {
            return new ClassPathResource(RESOURCE).getContentAsString(StandardCharsets.UTF_8).lines().toList();
        } catch (IOException e) {
            throw new UncheckedIOException(e);
        }
    }
}
