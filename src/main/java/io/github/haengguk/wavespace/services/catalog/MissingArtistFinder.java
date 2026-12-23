package io.github.haengguk.wavespace.services.catalog;

import io.github.haengguk.wavespace.config.CatalogExpandProperties;
import io.github.haengguk.wavespace.models.PreferredGenre;
import io.github.haengguk.wavespace.repositories.ArtistCandidateRepository;
import io.github.haengguk.wavespace.repositories.ArtistCandidateRepository.UnlinkedGenre;
import io.github.haengguk.wavespace.repositories.DigPoolRepository;
import io.github.haengguk.wavespace.services.catalog.PickedArtists.PickedArtist;
import org.springframework.stereotype.Component;

import java.util.ArrayList;
import java.util.HashMap;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Objects;
import java.util.TreeMap;

// 곡 풀 확장이 맨 먼저 채울 팀. 직접 고른 명단과 비슷한 아티스트 목록에 이름만 있는 팀.
// 실패한 팀까지 앞에 두면 매번 같은 자리에서 멈추므로 아직 조회한 적 없는 팀만
@Component
public class MissingArtistFinder {

    // 선호 장르에 묶이지 않는 장르가 함께 서는 줄. 맨 뒤
    private static final int OTHER_LANE = PreferredGenre.values().length;
    // 선호 장르에서는 포크에 묶이지만 포크 줄을 거의 다 차지해 기타 줄로 보냄
    private static final List<String> COUNTRY = List.of("Country", "컨트리");

    public record Remaining(int picked, int unlinked) {
        public int total() {
            return picked + unlinked;
        }
    }

    private final PickedArtists pickedArtists;
    private final ArtistCandidateRepository candidateRepository;
    private final DigPoolRepository poolRepository;
    private final CatalogExpandProperties properties;

    public MissingArtistFinder(PickedArtists pickedArtists, ArtistCandidateRepository candidateRepository,
            DigPoolRepository poolRepository, CatalogExpandProperties properties) {
        this.pickedArtists = pickedArtists;
        this.candidateRepository = candidateRepository;
        this.poolRepository = poolRepository;
        this.properties = properties;
    }

    // 파일에 적힌 순서. 공연이나 차트로 먼저 등록됐지만 대표곡이 없는 팀도 포함
    List<ExpandTarget> picked() {
        Map<Long, ExpandTarget> waiting = new HashMap<>();
        candidateRepository.findUntried(pickedArtists.ids())
                .forEach(candidate -> waiting.put(candidate.itunesArtistId(), ExpandTarget.of(candidate)));
        Map<Long, Long> registered = new HashMap<>();
        poolRepository.findUntriedArtists(pickedArtists.ids())
                .forEach(artist -> registered.put(artist.itunesArtistId(), artist.id()));
        for (PickedArtist artist : pickedArtists.artists()) {
            Long artistId = registered.get(artist.itunesArtistId());
            if (artistId != null) {
                waiting.put(artist.itunesArtistId(),
                        new ExpandTarget(artist.itunesArtistId(), artist.domestic(), artistId, null));
            }
        }
        return pickedArtists.artists().stream()
                .map(artist -> waiting.get(artist.itunesArtistId()))
                .filter(Objects::nonNull)
                .toList();
    }

    // 장르별 줄이고 줄 안은 여러 목록에 나온 순. K-Pop은 더 늘리지 않으므로 그 줄은 뺌
    List<List<ExpandTarget>> unlinkedByGenre() {
        if (properties.similarMinMentions() == 0) {
            return List.of();
        }
        Map<ExpandTarget, Map<Integer, Integer>> tracksByLane = new LinkedHashMap<>();
        for (UnlinkedGenre row : candidateRepository.findUntriedUnlinked(properties.similarMinMentions())) {
            tracksByLane.computeIfAbsent(ExpandTarget.of(row.candidate()), key -> new TreeMap<>())
                    .merge(lane(row.genre()), row.tracks(), Integer::sum);
        }
        Map<Integer, List<ExpandTarget>> lanes = new TreeMap<>();
        tracksByLane.forEach((target, tracks) ->
                lanes.computeIfAbsent(largest(tracks), key -> new ArrayList<>()).add(target));
        lanes.remove(PreferredGenre.KPOP.ordinal());
        return List.copyOf(lanes.values());
    }

    public Remaining remaining() {
        List<ExpandTarget> picked = picked();
        long unlinked = unlinkedByGenre().stream().flatMap(List::stream)
                .filter(target -> !pickedArtists.ids().contains(target.itunesArtistId()))
                .count();
        return new Remaining(picked.size(), (int) unlinked);
    }

    private static int lane(String genre) {
        if (genre == null || COUNTRY.stream().anyMatch(genre::equalsIgnoreCase)) {
            return OTHER_LANE;
        }
        return PreferredGenre.findByItunesGenre(genre).map(PreferredGenre::ordinal).orElse(OTHER_LANE);
    }

    // 곡 수가 같으면 앞 장르
    private static int largest(Map<Integer, Integer> tracksByLane) {
        int best = OTHER_LANE;
        int most = 0;
        for (Map.Entry<Integer, Integer> lane : tracksByLane.entrySet()) {
            if (lane.getValue() > most) {
                best = lane.getKey();
                most = lane.getValue();
            }
        }
        return best;
    }
}
