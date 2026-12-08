package io.github.haengguk.wavespace.services;

import io.github.haengguk.wavespace.dto.DigReasonDto;
import io.github.haengguk.wavespace.dto.DigReasonDto.ArtistRef;
import io.github.haengguk.wavespace.dto.DigReasonDto.ListRef;
import io.github.haengguk.wavespace.dto.DigReasonDto.UserRef;
import io.github.haengguk.wavespace.models.Artist;
import io.github.haengguk.wavespace.models.ArtistImageStatus;
import io.github.haengguk.wavespace.models.DigSeedKind;
import io.github.haengguk.wavespace.models.DigSource;
import io.github.haengguk.wavespace.models.PreferredGenre;
import io.github.haengguk.wavespace.models.RatingScale;
import io.github.haengguk.wavespace.repositories.DigCandidateRepository;
import io.github.haengguk.wavespace.repositories.DigCandidateRepository.ChartRow;
import io.github.haengguk.wavespace.repositories.DigCandidateRepository.DigTrackRow;
import io.github.haengguk.wavespace.repositories.DigCandidateRepository.FriendRatingRow;
import io.github.haengguk.wavespace.repositories.DigCandidateRepository.LinkRow;
import io.github.haengguk.wavespace.repositories.DigCandidateRepository.SeedRow;
import io.github.haengguk.wavespace.repositories.DigCandidateRepository.SongRef;
import io.github.haengguk.wavespace.services.catalog.ArtistDigTrackSyncService;
import io.github.haengguk.wavespace.services.catalog.ArtistSimilarSyncService;
import org.springframework.stereotype.Service;

import java.math.BigDecimal;
import java.time.LocalDateTime;
import java.util.ArrayList;
import java.util.Collection;
import java.util.Collections;
import java.util.HashSet;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Objects;
import java.util.Random;
import java.util.Set;
import java.util.stream.Collectors;

// 소스별 디깅 후보 목록. 후보 하나가 카드 한 장 자리이고, 아티스트 소스는 고를 곡을 우선순위대로 여러 개 가짐.
// 목록은 (사용자, 날짜, 소스) 시드로 섞어 같은 날 다시 열면 남은 곡 위주로 이어지고 다음 날 새 조합이 됨
@Service
public class DigCandidateFinder {

    // 4.0점 이상(반 단위 정수). 배치가 대표곡을 모으는 시드 기준과 같음
    static final int HIGH_RATING_HALF = ArtistDigTrackSyncService.SEED_MIN_RATING_HALF;
    // 넘긴 곡이 다시 후보가 되기까지의 기간
    static final int SKIP_DAYS = 90;
    private static final int MAX_SEEDS = 10;
    private static final int FRIEND_DAYS = 90;
    // 대표곡 수집 순위 1~2위는 대표곡, 3~10위는 수록곡
    private static final int FEATURED_LAST_POSITION = 2;
    private static final int FRIEND_ROWS = 300;
    private static final int LIST_ROWS = 200;
    private static final int CHART_ROWS = 300;
    private static final int SHOWN_FRIENDS = 2;

    public record Candidate(DigSource source, List<SongRef> songs, DigReasonDto reason) {
    }

    public record Seed(Long artistId, Long itunesArtistId, String name, DigSeedKind kind, BigDecimal rating) {

        ArtistRef ref() {
            return new ArtistRef(name, itunesArtistId);
        }
    }

    // pending이면 비슷한 아티스트 가운데 대표곡을 아직 모으지 않은 아티스트가 있음
    public record SeedArtistCandidates(List<Candidate> candidates, boolean pending) {
    }

    // 요청 한 번의 기준 시각과 결정론적 섞기
    public record DigContext(Long userId, LocalDateTime now) {

        LocalDateTime skipSince() {
            return now.minusDays(SKIP_DAYS);
        }

        Random random(Object... parts) {
            return new Random(Objects.hash(userId, now.toLocalDate(), List.of(parts)));
        }
    }

    private final DigCandidateRepository repository;

    public DigCandidateFinder(DigCandidateRepository repository) {
        this.repository = repository;
    }

    public List<Seed> seeds(DigContext context) {
        return repository.findSeeds(context.userId(), HIGH_RATING_HALF, MAX_SEEDS).stream()
                .map(DigCandidateFinder::seed)
                .toList();
    }

    // 판본만 다른 같은 곡까지 거르는 데 쓰는 이미 판단한 곡의 키
    public Set<String> judgedKeys(DigContext context) {
        return repository.findJudgedSongs(context.userId(), context.skipSince()).stream()
                .map(DigCandidateFinder::editionKey)
                .collect(Collectors.toSet());
    }

    // 시드와 연결된 비슷한 아티스트 가운데 내가 모르는 아티스트. 여러 시드에 걸치면 앞선 시드를 근거로 씀
    public List<Candidate> similarArtists(DigContext context, List<Seed> seeds, double featuredRatio) {
        if (seeds.isEmpty()) {
            return List.of();
        }
        Set<Long> known = repository.findKnownItunesArtistIds(context.userId());
        Map<Long, Seed> seedById = new LinkedHashMap<>();
        seeds.forEach(seed -> seedById.put(seed.artistId(), seed));
        Map<Long, List<LinkRow>> linksBySeed = repository
                .findLinks(seedById.keySet(), ArtistSimilarSyncService.LINKED_TARGET).stream()
                .collect(Collectors.groupingBy(LinkRow::seedArtistId, LinkedHashMap::new, Collectors.toList()));
        Map<Long, Seed> seedOf = new LinkedHashMap<>();
        for (Seed seed : seeds) {
            for (LinkRow link : linksBySeed.getOrDefault(seed.artistId(), List.of())) {
                if (!seedById.containsKey(link.artistId()) && !known.contains(link.itunesArtistId())) {
                    seedOf.putIfAbsent(link.artistId(), seed);
                }
            }
        }
        List<Candidate> candidates = fromDigTracks(context, seedOf.keySet(), featuredRatio, DigSource.SIMILAR_ARTIST,
                artistId -> {
                    Seed seed = seedOf.get(artistId);
                    return DigReasonDto.ofSeed(seed.ref(), seed.kind(), seed.rating());
                });
        return shuffled(candidates, context, DigSource.SIMILAR_ARTIST);
    }

    // 시드 아티스트 자신의 아직 판단하지 않은 곡. 근거의 아티스트는 곡의 아티스트 자신
    public List<Candidate> knownArtists(DigContext context, List<Seed> seeds, double featuredRatio) {
        Map<Long, Seed> seedById = new LinkedHashMap<>();
        seeds.forEach(seed -> seedById.put(seed.artistId(), seed));
        List<Candidate> candidates = fromDigTracks(context, seedById.keySet(), featuredRatio, DigSource.KNOWN_ARTIST,
                artistId -> {
                    Seed seed = seedById.get(artistId);
                    return DigReasonDto.ofSeed(seed.ref(), seed.kind(), seed.rating());
                });
        return shuffled(candidates, context, DigSource.KNOWN_ARTIST);
    }

    // 아티스트 화면에서 고른 시드와 비슷한 아티스트의 곡. 시드 자신은 제외
    public SeedArtistCandidates seedArtist(DigContext context, Artist seed, double featuredRatio) {
        List<LinkRow> links = repository.findLinks(List.of(seed.getId()), ArtistSimilarSyncService.LINKED_TARGET);
        Set<Long> artistIds = links.stream().map(LinkRow::artistId).collect(Collectors.toCollection(HashSet::new));
        ArtistRef ref = new ArtistRef(seed.getName(), seed.getItunesArtistId());
        List<Candidate> candidates = fromDigTracks(context, artistIds, featuredRatio, DigSource.SIMILAR_ARTIST,
                artistId -> DigReasonDto.ofSeed(ref, DigSeedKind.SEED, null));
        boolean pending = links.stream()
                .anyMatch(link -> ArtistImageStatus.PENDING.name().equals(link.digStatus()));
        return new SeedArtistCandidates(shuffled(candidates, context, DigSource.SIMILAR_ARTIST), pending);
    }

    // 팔로우한 사람이 최근 90일 안에 높게 평가한 곡. 근거에는 최근에 평가한 사람부터 두 명과 전체 인원
    public List<Candidate> friendRatings(DigContext context) {
        List<FriendRatingRow> rows = repository.findFriendRatings(context.userId(), HIGH_RATING_HALF,
                context.now().minusDays(FRIEND_DAYS), context.skipSince(), FRIEND_ROWS);
        Map<Long, List<FriendRatingRow>> bySong = rows.stream()
                .collect(Collectors.groupingBy(row -> row.song().songId(), LinkedHashMap::new, Collectors.toList()));
        List<Candidate> candidates = new ArrayList<>();
        for (List<FriendRatingRow> ratings : bySong.values()) {
            Map<Long, UserRef> users = new LinkedHashMap<>();
            ratings.forEach(row -> users.putIfAbsent(row.userId(),
                    new UserRef(row.userId(), row.username(), RatingScale.fromHalf(row.ratingHalf()))));
            List<UserRef> shown = users.values().stream().limit(SHOWN_FRIENDS).toList();
            candidates.add(new Candidate(DigSource.FRIEND_RATING, List.of(ratings.get(0).song()),
                    DigReasonDto.ofUsers(shown, users.size())));
        }
        return shuffled(candidates, context, DigSource.FRIEND_RATING);
    }

    public List<Candidate> listNeighbors(DigContext context) {
        List<Candidate> candidates = repository
                .findListNeighbors(context.userId(), HIGH_RATING_HALF, context.skipSince(), LIST_ROWS).stream()
                .map(row -> new Candidate(DigSource.LIST_NEIGHBOR, List.of(row.song()),
                        DigReasonDto.ofList(new ListRef(row.listId(), row.listTitle()))))
                .collect(Collectors.toCollection(ArrayList::new));
        return shuffled(candidates, context, DigSource.LIST_NEIGHBOR);
    }

    // 내 선호 장르에 속하는 차트 곡. 근거에는 곡이 속한 선호 장르 이름. 차트에 없는 곡은 이 소스로 내지 않음
    public List<Candidate> preferredGenreCharts(DigContext context) {
        Map<String, String> labelByGenre = new LinkedHashMap<>();
        for (String code : repository.findPreferredGenres(context.userId())) {
            PreferredGenre.findByCode(code).ifPresent(genre -> CatalogFilters.itunesGenreNames(genre)
                    .forEach(name -> labelByGenre.putIfAbsent(name, genre.getLabel())));
        }
        if (labelByGenre.isEmpty()) {
            return List.of();
        }
        List<Candidate> candidates = new ArrayList<>();
        for (ChartRow row : repository.findChartSongs(context.userId(), labelByGenre.keySet(), context.skipSince(),
                CHART_ROWS)) {
            String label = row.genre() == null ? null : labelByGenre.get(row.genre().toLowerCase(Locale.ROOT));
            if (label != null) {
                candidates.add(new Candidate(DigSource.GENRE_CHART, List.of(row.song()),
                        DigReasonDto.ofGenre(label)));
            }
        }
        return shuffled(candidates, context, DigSource.GENRE_CHART);
    }

    // 장르와 무관한 차트 곡. 마지막 폴백
    public List<Candidate> charts(DigContext context) {
        List<Candidate> candidates = repository
                .findChartSongs(context.userId(), List.of(), context.skipSince(), CHART_ROWS).stream()
                .map(row -> new Candidate(DigSource.CHART, List.of(row.song()), DigReasonDto.ofGenre(null)))
                .collect(Collectors.toCollection(ArrayList::new));
        return shuffled(candidates, context, DigSource.CHART);
    }

    static String editionKey(SongRef song) {
        return SongDuplicates.keyOf(song.title(), song.artist(), song.songId());
    }

    private interface ReasonOf {
        DigReasonDto reason(Long artistId);
    }

    // 한 세션에 같은 아티스트는 한 곡이라 아티스트마다 후보 하나. 대표곡과 수록곡 중 어느 쪽을 먼저 볼지는 비율로 정하고,
    // 그쪽에 남은 곡이 없으면 다른 쪽 곡이 이어서 나옴
    private List<Candidate> fromDigTracks(DigContext context, Collection<Long> artistIds, double featuredRatio,
            DigSource source, ReasonOf reasonOf) {
        Map<Long, List<DigTrackRow>> byArtist = repository
                .findDigTracks(artistIds, context.userId(), context.skipSince()).stream()
                .collect(Collectors.groupingBy(DigTrackRow::artistId, LinkedHashMap::new, Collectors.toList()));
        List<Candidate> candidates = new ArrayList<>();
        byArtist.forEach((artistId, tracks) -> {
            Random random = context.random("artist", artistId);
            List<SongRef> featured = new ArrayList<>();
            List<SongRef> rest = new ArrayList<>();
            tracks.forEach(track -> (track.position() <= FEATURED_LAST_POSITION ? featured : rest).add(track.song()));
            boolean featuredFirst = random.nextDouble() < featuredRatio;
            Collections.shuffle(featured, random);
            Collections.shuffle(rest, random);
            List<SongRef> ordered = new ArrayList<>(featuredFirst ? featured : rest);
            ordered.addAll(featuredFirst ? rest : featured);
            candidates.add(new Candidate(source, ordered, reasonOf.reason(artistId)));
        });
        return candidates;
    }

    private static List<Candidate> shuffled(List<Candidate> candidates, DigContext context, DigSource source) {
        List<Candidate> copy = new ArrayList<>(candidates);
        Collections.shuffle(copy, context.random(source.name()));
        return copy;
    }

    private static Seed seed(SeedRow row) {
        BigDecimal rating = row.ratingHalf() == null ? null : RatingScale.fromHalf(row.ratingHalf());
        return new Seed(row.artistId(), row.itunesArtistId(), row.name(), DigSeedKind.valueOf(row.kind()), rating);
    }
}
