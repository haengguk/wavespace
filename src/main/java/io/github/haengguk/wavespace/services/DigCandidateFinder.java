package io.github.haengguk.wavespace.services;

import io.github.haengguk.wavespace.config.DigPreferenceProperties;
import io.github.haengguk.wavespace.config.DigSessionProperties;
import io.github.haengguk.wavespace.config.TasteProperties;
import io.github.haengguk.wavespace.dto.DigReasonDto;
import io.github.haengguk.wavespace.dto.DigReasonDto.ArtistRef;
import io.github.haengguk.wavespace.dto.DigReasonDto.LabelRef;
import io.github.haengguk.wavespace.dto.DigReasonDto.ListRef;
import io.github.haengguk.wavespace.dto.DigReasonDto.UserRef;
import io.github.haengguk.wavespace.models.AppleSubgenre;
import io.github.haengguk.wavespace.models.Artist;
import io.github.haengguk.wavespace.models.ArtistImageStatus;
import io.github.haengguk.wavespace.models.DigSeedKind;
import io.github.haengguk.wavespace.models.DigSource;
import io.github.haengguk.wavespace.models.PreferredGenre;
import io.github.haengguk.wavespace.models.RatingScale;
import io.github.haengguk.wavespace.repositories.DigCandidateRepository;
import io.github.haengguk.wavespace.repositories.DigCandidateRepository.ChartRow;
import io.github.haengguk.wavespace.repositories.DigCandidateRepository.DigTrackRow;
import io.github.haengguk.wavespace.repositories.DigCandidateRepository.DomesticMateRow;
import io.github.haengguk.wavespace.repositories.DigCandidateRepository.FriendRatingRow;
import io.github.haengguk.wavespace.repositories.DigCandidateRepository.GenreCount;
import io.github.haengguk.wavespace.repositories.DigCandidateRepository.GenreSongFilter;
import io.github.haengguk.wavespace.repositories.DigCandidateRepository.LabelMateRow;
import io.github.haengguk.wavespace.repositories.DigCandidateRepository.LinkRow;
import io.github.haengguk.wavespace.repositories.DigCandidateRepository.NeighborRatingRow;
import io.github.haengguk.wavespace.repositories.DigCandidateRepository.SavedSeedRow;
import io.github.haengguk.wavespace.repositories.DigCandidateRepository.SecondHopRow;
import io.github.haengguk.wavespace.repositories.DigCandidateRepository.SeedRow;
import io.github.haengguk.wavespace.repositories.DigCandidateRepository.ShownArtistRow;
import io.github.haengguk.wavespace.repositories.DigCandidateRepository.SongRef;
import io.github.haengguk.wavespace.repositories.DigCandidateRepository.YearRange;
import io.github.haengguk.wavespace.services.catalog.ArtistDigTrackSyncService;
import io.github.haengguk.wavespace.services.catalog.ArtistNames;
import io.github.haengguk.wavespace.services.catalog.ArtistSimilarSyncService;
import org.springframework.stereotype.Service;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.Collection;
import java.util.Collections;
import java.util.Comparator;
import java.util.EnumSet;
import java.util.HashMap;
import java.util.HashSet;
import java.util.LinkedHashMap;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Objects;
import java.util.Optional;
import java.util.Random;
import java.util.Set;
import java.util.TreeSet;
import java.util.function.Function;
import java.util.function.Predicate;
import java.util.function.Supplier;
import java.util.stream.Collectors;
import java.util.stream.IntStream;
import java.util.stream.Stream;

// 소스별 디깅 후보 목록. 후보 하나가 카드 한 장 자리이고, 아티스트 소스는 고를 곡을 우선순위대로 여러 개 가짐.
// 목록은 (사용자, 날짜, 소스) 시드로 섞어 같은 날 다시 열면 남은 곡 위주로 이어지고 다음 날 새 조합이 됨
@Service
public class DigCandidateFinder {

    // 4.0점 이상(반 단위 정수). 배치가 대표곡을 모으는 시드 기준과 같음
    static final int HIGH_RATING_HALF = ArtistDigTrackSyncService.SEED_MIN_RATING_HALF;
    // 넘긴 곡이 다시 후보가 되기까지의 기간
    static final int SKIP_DAYS = 90;
    private static final int MAX_SEEDS = DigPreferenceProperties.MAX_SEEDS;
    // 이만큼 담으면 여러 곡을 담은 아티스트
    private static final int REPEATED_SAVES = 2;
    private static final int FRIEND_DAYS = 90;
    // 비슷한 아티스트 가운데 먼저 쓰는 순위. 그 뒤는 유사도가 낮아 모자랄 때만
    private static final int NEAR_LINKS = ArtistSimilarSyncService.LINKED_TARGET;
    // 한 다리 건넌 아티스트를 읽을 수. 한 판에 10명 안팎을 쓰므로 열 판 넘게 이어 갈 수 있는 정도
    private static final int SECOND_HOP_ARTISTS = 150;
    // 대표곡 수집 순위 1~2위는 대표곡, 3~10위는 수록곡
    private static final int FEATURED_LAST_POSITION = 2;
    private static final int FRIEND_ROWS = 300;
    private static final int LIST_ROWS = 200;
    private static final int CHART_ROWS = 300;
    private static final int SHOWN_FRIENDS = 2;
    // 취향 이웃 한 명당 읽을 곡 수. 이웃 10명이면 최대 300곡
    private static final int NEIGHBOR_ROWS = 30;
    // 아티스트 시드 대체 출처의 후보 상한. 한 세션이 최대 20장이라 넉넉한 여유
    private static final int LABEL_MATES = 20;
    // 국내 몫에서 레이블 하나·장르 하나마다 읽을 수. 몫이 두 장이라 겹치거나 쉬는 아티스트를 빼고도 남는 정도
    private static final int DOMESTIC_MATES = 10;
    // 담은 국내 아티스트의 국내 연결을 확인할 인원(최근 순, 여러 곡 순 각각). 시드가 최대 10명이라 낼 곡이 없는 사람을 빼고도 남는 정도
    private static final int DOMESTIC_LINK_ROWS = 20;
    private static final int DOMESTIC_GENRE_SAMPLE = 1000;
    // 시드 곡 발매 연도의 가운데 값에서 앞뒤 이만큼까지를 활동 시기가 가까운 곡으로 봄
    private static final int ERA_YEARS = 5;
    // 같은 장르를 찾는 단계: 같은 이름·가까운 시기 → 같은 묶음·가까운 시기 → 같은 이름 → 같은 묶음
    private static final int GENRE_STAGES = 4;
    // 하위 장르 하나에서 뽑는 아티스트 수의 범위와, 하위 장르가 여럿일 때 함께 나눠 쓰는 수.
    // 그중 곡을 읽을 아티스트 수는 한 판(예비 포함 최대 26장)에 겹치거나 쉬는 아티스트를 빼고도 남는 정도
    private static final int MAX_PER_SUBGENRE = 40;
    private static final int MIN_PER_SUBGENRE = 5;
    private static final int SUBGENRE_POOL = 120;
    private static final int SUBGENRE_ARTISTS = 60;
    private static final int FAN_ROWS = 200;
    private static final int GENRE_ROWS = 200;
    // 장르별 인기곡 목록이 장르당 최대 100곡
    private static final int GENRE_TOP_ROWS = 100;

    public record Candidate(DigSource source, List<SongRef> songs, DigReasonDto reason) {
    }

    public record Seed(Long artistId, Long itunesArtistId, String name, DigSeedKind kind, BigDecimal rating) {

        ArtistRef ref() {
            return new ArtistRef(name, itunesArtistId);
        }
    }

    // 용도별 시드. forSimilar는 비슷한 아티스트의 곡, forKnown은 시드 자신의 다른 곡을 찾을 때.
    // known은 내가 아는 아티스트(iTunes ID). 여러 조회가 함께 쓰므로 시드를 고를 때 한 번만 읽음
    public record SeedSet(List<Seed> forSimilar, List<Seed> forKnown, Set<Long> known) {
    }

    // pending이면 이어진 아티스트 가운데 대표곡을 아직 모으지 않은 아티스트가 있음.
    // pendingNeighborIds는 그 가운데 시드의 수집 사슬이 모으지 않는 대체 출처 아티스트(artists.id).
    // 나머지 셋은 달라고 할 때만 조회. far는 candidates에 넣지 않은 열한 번째부터의 비슷한 아티스트,
    // secondHop은 한 다리 건넌 아티스트, distant는 SimilarLinks의 먼 연결
    public record SeedArtistCandidates(List<Candidate> candidates, boolean pending, List<Long> pendingNeighborIds,
            Supplier<List<Candidate>> far, Supplier<List<Candidate>> secondHop, Supplier<List<Candidate>> distant) {

        SeedArtistCandidates(List<Candidate> candidates, boolean pending, List<Long> pendingNeighborIds) {
            this(candidates, pending, pendingNeighborIds, List::of, List::of, List::of);
        }
    }

    // 비슷한 아티스트 연결을 가까운 것과 먼 것으로 나눈 결과. 두 목록 모두 시드마다 가까운 순.
    // 먼 연결은 시드만 상대를 꼽았고 장르도 다른 아티스트. 누구와도 함께 듣는 인기 아티스트가 주로 여기에 들고,
    // 작은 아티스트는 상대가 꼽아 주지 않는 것이 보통이라 장르가 맞으면 가까운 연결로 둠
    public record SimilarLinks(List<LinkRow> close, List<LinkRow> distant) {
    }

    // 요청 한 번의 기준 시각과 결정론적 섞기. 섞기 기준 날짜는 세션이면 오늘, 주간 디깅이면 그 주 월요일
    public record DigContext(Long userId, LocalDateTime now, LocalDate shuffleDay) {

        public DigContext(Long userId, LocalDateTime now) {
            this(userId, now, now.toLocalDate());
        }

        LocalDateTime skipSince() {
            return now.minusDays(SKIP_DAYS);
        }

        Random random(Object... parts) {
            return new Random(Objects.hash(userId, shuffleDay, List.of(parts)));
        }

        // SQL에서 섞을 때 쓰는 값. 같은 사용자의 같은 날에는 같은 순서
        String salt() {
            return userId + ":" + shuffleDay;
        }
    }

    private final DigCandidateRepository repository;
    private final TasteProperties tasteProperties;
    private final DigPreferenceProperties preferences;
    private final DigSessionProperties properties;

    public DigCandidateFinder(DigCandidateRepository repository, TasteProperties tasteProperties,
            DigPreferenceProperties preferences, DigSessionProperties properties) {
        this.repository = repository;
        this.tasteProperties = tasteProperties;
        this.preferences = preferences;
        this.properties = properties;
    }

    // 평가 쪽(평가·최애·나중에 듣기)과 디깅에서 담은 쪽이 자리를 나눠 씀.
    // 담은 쪽은 용도마다 아직 낼 곡이 있는 아티스트만 골라, 곡을 모으지 않았거나 다 판단한 아티스트의 자리는 다음 아티스트에게 넘김
    public SeedSet seeds(DigContext context) {
        Set<Long> known = repository.findKnownItunesArtistIds(context.userId());
        boolean sharedSlots = preferences.savedSeeds() == 0;
        List<Seed> rated = repository.findSeeds(context.userId(), HIGH_RATING_HALF, sharedSlots, MAX_SEEDS).stream()
                .map(DigCandidateFinder::seed)
                .toList();
        if (sharedSlots) {
            return new SeedSet(rated, rated, known);
        }
        List<SavedSeedRow> saved = repository.findSavedSeeds(context.userId(), known,
                context.now().minusDays(preferences.savedRepeatDays()), context.skipSince(),
                properties.similarLinkLimit());
        Set<Long> domesticLinked = domesticLinked(context, saved, known);
        return new SeedSet(
                pickSeeds(rated, saved.stream()
                        .filter(row -> row.hasSimilarTracks() || domesticLinked.contains(row.artistId()))
                        .toList()),
                pickSeeds(rated, saved.stream().filter(SavedSeedRow::hasOwnTracks).toList()), known);
    }

    // 담은 국내 아티스트 가운데 같은 레이블이나 같은 장르의 국내 곡으로 카드를 낼 수 있는 아티스트(artists.id).
    // 국내 아티스트는 이어진 아티스트가 드물어 이 조건이 없으면 시드가 되지 못함. 국내 몫이 꺼져 있으면 낼 자리가 없어 찾지 않음.
    // 시드가 될 수 있는 순서(최근 순, 여러 곡 순)의 앞쪽만 확인해, 수백 명을 담은 사람도 조회가 늘지 않게 함
    private Set<Long> domesticLinked(DigContext context, List<SavedSeedRow> saved, Set<Long> known) {
        if (properties.domesticCards() == 0) {
            return Set.of();
        }
        List<SavedSeedRow> rows = Stream.of(saved, repeated(saved))
                .flatMap(ordered -> ordered.stream()
                        .filter(row -> !row.hasSimilarTracks())
                        .limit(DOMESTIC_LINK_ROWS))
                .distinct()
                .toList();
        if (rows.isEmpty()) {
            return Set.of();
        }
        Set<Long> domestic = domesticOf(rows.stream().map(SavedSeedRow::itunesArtistId).toList());
        Map<Long, Long> artistIdByItunes = rows.stream()
                .filter(row -> domestic.contains(row.itunesArtistId()))
                .collect(Collectors.toMap(SavedSeedRow::itunesArtistId, SavedSeedRow::artistId));
        Set<Long> linked = domesticMates(context, artistIdByItunes.values(), known, 1).stream()
                .map(DomesticMateRow::seedArtistId)
                .collect(Collectors.toCollection(HashSet::new));

        Map<Long, Set<String>> genres = namedGenres(artistIdByItunes.entrySet().stream()
                .filter(entry -> !linked.contains(entry.getValue()))
                .map(Map.Entry::getKey)
                .toList());
        Set<String> usable = repository.findUsableDomesticGenres(context.userId(), union(genres.values()), known,
                normalizedLabels(properties.domesticLabels()), context.skipSince());
        genres.forEach((itunesArtistId, names) -> {
            if (!Collections.disjoint(names, usable)) {
                linked.add(artistIdByItunes.get(itunesArtistId));
            }
        });
        return linked;
    }

    // 평가 쪽 몫 → 담은 쪽 몫(최근 담은 순, 여러 곡을 담은 순) → 남는 자리는 평가 쪽 나머지, 담은 쪽 나머지 순.
    // 양쪽과 비슷한 아티스트는 앞선 시드가 근거가 되므로, 고른 순서와 관계없이 평가 쪽을 앞에 둠
    private List<Seed> pickSeeds(List<Seed> rated, List<SavedSeedRow> savedRows) {
        int savedSlots = preferences.savedSeeds();
        List<Seed> recent = savedRows.stream().map(DigCandidateFinder::savedSeed).toList();
        List<Seed> repeated = repeated(savedRows).stream().map(DigCandidateFinder::savedSeed).toList();

        Set<Long> used = new HashSet<>();
        List<Seed> ratedSeeds = new ArrayList<>();
        List<Seed> savedSeeds = new ArrayList<>();
        fillUpTo(ratedSeeds, MAX_SEEDS - savedSlots, rated, used);
        fillUpTo(savedSeeds, Math.min(preferences.savedRecentSeeds(), savedSlots), recent, used);
        fillUpTo(savedSeeds, savedSlots, repeated, used);
        fillUpTo(savedSeeds, savedSlots, recent, used);
        fillUpTo(ratedSeeds, MAX_SEEDS - savedSeeds.size(), rated, used);
        fillUpTo(savedSeeds, MAX_SEEDS - ratedSeeds.size(), recent, used);

        List<Seed> picked = new ArrayList<>(ratedSeeds);
        picked.addAll(savedSeeds);
        return picked;
    }

    // 여러 곡을 담은 아티스트를 곡 수 순으로. 곡 수가 같으면 최근에 담은 순서 그대로
    private static List<SavedSeedRow> repeated(List<SavedSeedRow> rows) {
        return rows.stream()
                .filter(row -> row.recentSongs() >= REPEATED_SAVES)
                .sorted(Comparator.comparingInt(SavedSeedRow::recentSongs).reversed())
                .toList();
    }

    // 이미 고른 아티스트는 건너뛰고 size명이 될 때까지 앞에서부터
    private static void fillUpTo(List<Seed> target, int size, List<Seed> candidates, Set<Long> used) {
        for (Seed candidate : candidates) {
            if (target.size() >= size) {
                return;
            }
            if (used.add(candidate.artistId())) {
                target.add(candidate);
            }
        }
    }

    // 판본만 다른 같은 곡까지 거르는 데 쓰는 이미 판단한 곡의 키. 이번 주 주간 디깅 묶음의 곡도 함께 막아
    // 같은 주에 세션에서 먼저 나오지 않게 함(묶음에서 판단한 곡은 원래 빠지므로 남은 곡만 새로 막히는 셈)
    public Set<String> judgedKeys(DigContext context) {
        Set<String> keys = repository.findJudgedSongs(context.userId(), context.skipSince()).stream()
                .map(DigCandidateFinder::editionKey)
                .collect(Collectors.toCollection(HashSet::new));
        LocalDate weekStart = WeeklyDigService.weekStartOf(context.now().toLocalDate());
        keys.addAll(weeklyDigKeys(context.userId(), weekStart, weekStart.plusWeeks(1)));
        return keys;
    }

    // 지난 주간 디깅 묶음(week_start가 since 이상 until 미만)에 있던 곡의 키. 판단 여부와 관계없이 판본까지 거름
    public Set<String> weeklyDigKeys(Long userId, LocalDate since, LocalDate until) {
        return repository.findWeeklyDigSongs(userId, since, until).stream()
                .map(DigCandidateFinder::editionKey)
                .collect(Collectors.toSet());
    }

    // 거듭 넘겨 잠시 쉬는 아티스트(iTunes ID). 횟수나 쉬는 기간이 0이면 아무도 쉬지 않음
    public Set<Long> restingArtistIds(DigContext context) {
        if (preferences.skipRestCount() == 0 || preferences.restDays() == 0) {
            return Set.of();
        }
        return repository.findRestingItunesArtistIds(context.userId(), HIGH_RATING_HALF, preferences.skipRestCount(),
                context.now().minusDays(preferences.skipWindowDays()),
                context.now().minusDays(preferences.restDays()));
    }

    // seedItunesIds는 시드의 artists.id → iTunes 아티스트 ID
    public SimilarLinks similarLinks(Map<Long, Long> seedItunesIds) {
        List<LinkRow> links = repository.findLinks(seedItunesIds.keySet(), properties.similarLinkLimit());
        Set<Long> compared = new HashSet<>();
        links.stream().filter(LinkRow::oneSided).forEach(link -> {
            compared.add(seedItunesIds.get(link.seedArtistId()));
            compared.add(link.itunesArtistId());
        });
        if (compared.isEmpty()) {
            return new SimilarLinks(links, List.of());
        }
        Map<Long, SeedGenres> genres = genresOf(compared);
        Map<Boolean, List<LinkRow>> byDistance = links.stream().collect(Collectors.partitioningBy(link ->
                link.oneSided() && !genres.get(seedItunesIds.get(link.seedArtistId()))
                        .overlaps(genres.get(link.itunesArtistId()))));
        return new SimilarLinks(byDistance.get(false), byDistance.get(true));
    }

    // 아티스트(iTunes ID)마다 주요 장르. 장르를 모르는 아티스트도 빈 값으로 들어 있음
    private Map<Long, SeedGenres> genresOf(Set<Long> itunesArtistIds) {
        Map<Long, List<GenreCount>> counts = repository.findGenresByArtist(itunesArtistIds);
        return itunesArtistIds.stream().collect(Collectors.toMap(Function.identity(),
                id -> SeedGenres.of(counts.getOrDefault(id, List.of()))));
    }

    // 시드와 연결된 비슷한 아티스트 가운데 내가 모르는 아티스트. 가까운 순위, 먼 순위, 먼 연결(SimilarLinks)을 따로 섞은 묶음이고,
    // 뒤 묶음의 곡은 앞 묶음으로 자리가 차지 않을 때만 조회.
    // 여러 시드에 걸치면 앞 묶음으로 이어진 시드를, 그런 시드가 여럿이면 앞선 시드를 근거로 씀
    public List<Supplier<List<Candidate>>> similarArtists(DigContext context, SeedSet seedSet, double featuredRatio) {
        List<Seed> seeds = seedSet.forSimilar();
        if (seeds.isEmpty()) {
            return List.of();
        }
        Map<Long, Seed> seedById = new LinkedHashMap<>();
        seeds.forEach(seed -> seedById.put(seed.artistId(), seed));
        SimilarLinks links = similarLinks(seeds.stream()
                .collect(Collectors.toMap(Seed::artistId, Seed::itunesArtistId, (first, second) -> first)));
        Predicate<LinkRow> unknown = link -> !seedById.containsKey(link.artistId())
                && !seedSet.known().contains(link.itunesArtistId());
        Map<Long, Seed> near = seedOfLinked(seeds, links.close(),
                unknown.and(link -> link.rank() <= NEAR_LINKS));
        Map<Long, Seed> far = seedOfLinked(seeds, links.close(),
                unknown.and(link -> !near.containsKey(link.artistId())));
        Map<Long, Seed> distant = seedOfLinked(seeds, links.distant(),
                unknown.and(link -> !near.containsKey(link.artistId()) && !far.containsKey(link.artistId())));
        return List.of(() -> shuffled(similarTo(context, near, featuredRatio), context, DigSource.SIMILAR_ARTIST),
                () -> shuffled(similarTo(context, far, featuredRatio), context, "similar-far"),
                () -> shuffled(similarTo(context, distant, featuredRatio), context, "similar-distant"));
    }

    // 이어진 아티스트(artists.id)마다 근거로 쓸 시드. 여러 시드에 이어졌으면 앞선 시드
    private static Map<Long, Seed> seedOfLinked(List<Seed> seeds, List<LinkRow> links, Predicate<LinkRow> included) {
        Map<Long, List<LinkRow>> bySeed = links.stream().filter(included)
                .collect(Collectors.groupingBy(LinkRow::seedArtistId));
        Map<Long, Seed> seedOf = new LinkedHashMap<>();
        seeds.forEach(seed -> bySeed.getOrDefault(seed.artistId(), List.of())
                .forEach(link -> seedOf.putIfAbsent(link.artistId(), seed)));
        return seedOf;
    }

    private List<Candidate> similarTo(DigContext context, Map<Long, Seed> seedOf, double featuredRatio) {
        return fromDigTracks(context, seedOf.keySet(), featuredRatio, DigSource.SIMILAR_ARTIST, artistId -> {
            Seed seed = seedOf.get(artistId);
            return DigReasonDto.ofSeed(seed.ref(), seed.kind(), seed.rating());
        });
    }

    // 국내 몫의 후보. 시드 가운데 국내 아티스트마다 한 벌씩이고 담은 쪽 시드가 앞, 그 안의 순서는 날마다 다름.
    // 한 벌의 순서는 관계가 가까운 국내 비슷한 아티스트 → 같은 레이블의 국내 아티스트 → 국내 같은 장르이고 모두 모르는 아티스트.
    // similar는 이미 고른 장르와 아는 아티스트로 거른 가까운 순위의 비슷한 아티스트 후보, genre는 직접 고르기에서 고른
    // 장르(없으면 null). 레이블과 같은 장르 후보는 하위 장르 카드처럼 그 장르의 하위 장르까지(록이면 한국 록도).
    // 조회는 시드 전체를 한 번에 하되, 앞 단계에서 자리가 다 차면 뒤 단계는 조회하지 않음.
    // 쓰는 시드는 국내 몫 장수의 두 배까지. 나머지는 앞선 시드에 낼 곡이 하나도 없을 때만 필요한데 조회는 시드 수만큼 느려짐
    public List<Iterable<Candidate>> domesticPools(DigContext context, SeedSet seeds, List<Candidate> similar,
            double featuredRatio, PreferredGenre genre) {
        Set<Long> domestic = domesticOf(seeds.forSimilar().stream().map(Seed::itunesArtistId).toList());
        List<Seed> domesticSeeds = new ArrayList<>(seeds.forSimilar().stream()
                .filter(seed -> domestic.contains(seed.itunesArtistId()))
                .toList());
        if (domesticSeeds.isEmpty()) {
            return List.of();
        }
        Collections.shuffle(domesticSeeds, context.random("domestic-seeds"));
        domesticSeeds.sort(Comparator.comparing(seed -> seed.kind() != DigSeedKind.DIG_SAVE));
        List<Seed> used = domesticSeeds.stream().limit(2L * properties.domesticCards()).toList();
        Set<String> lowerGenres = genre == null ? null : lowerNames(genre);

        List<Supplier<Map<Long, List<Candidate>>>> stages = List.of(
                memoized(() -> bySeed(domesticArtists(similar.stream()
                        .filter(candidate -> domestic.contains(seedOf(candidate)))
                        .toList(), properties.domesticLabels()))),
                memoized(() -> bySeed(
                        domesticLabelMates(context, used, seeds.known(), featuredRatio, lowerGenres))),
                memoized(() -> bySeed(domesticGenre(context, used, seeds.known(), lowerGenres))));
        return used.stream()
                .<Iterable<Candidate>>map(seed -> () -> stages.stream()
                        .flatMap(stage -> stage.get().getOrDefault(seed.itunesArtistId(), List.of()).stream())
                        .iterator())
                .toList();
    }

    private List<Candidate> domesticLabelMates(DigContext context, List<Seed> seeds, Set<Long> known,
            double featuredRatio, Set<String> lowerGenres) {
        Map<Long, Seed> seedById = seeds.stream().collect(Collectors.toMap(Seed::artistId, seed -> seed));
        List<DomesticMateRow> mates = domesticMates(context, seedById.keySet(), known, DOMESTIC_MATES);
        Map<Long, List<SongRef>> songs = digTracks(context,
                mates.stream().map(DomesticMateRow::artistId).collect(Collectors.toSet()), featuredRatio);
        List<Candidate> candidates = mates.stream()
                .filter(mate -> songs.containsKey(mate.artistId()))
                .map(mate -> {
                    Seed seed = seedById.get(mate.seedArtistId());
                    return new Candidate(DigSource.LABEL_MATE, songs.get(mate.artistId()), DigReasonDto.ofSeedLabel(
                            seed.ref(), seed.kind(), seed.rating(), new LabelRef(mate.labelName(), mate.kind())));
                })
                .toList();
        return lowerGenres == null ? candidates : restrict(candidates, lowerGenres, Set.of());
    }

    // 근거에는 곡 자신의 장르
    private List<Candidate> domesticGenre(DigContext context, List<Seed> seeds, Set<Long> known,
            Set<String> lowerGenres) {
        Map<Long, Set<String>> genres = namedGenres(seeds.stream().map(Seed::itunesArtistId).toList());
        if (lowerGenres != null) {
            genres.values().forEach(names -> names.retainAll(lowerGenres));
        }
        List<ChartRow> rows = repository.findUnknownDomesticGenreSongs(context.userId(), union(genres.values()), known,
                normalizedLabels(properties.domesticLabels()), context.skipSince(), context.salt(),
                DOMESTIC_GENRE_SAMPLE);
        List<Candidate> candidates = new ArrayList<>();
        for (Seed seed : seeds) {
            Set<String> names = genres.getOrDefault(seed.itunesArtistId(), Set.of());
            candidates.addAll(shuffled(rows.stream()
                    .filter(row -> names.contains(row.genre().toLowerCase(Locale.ROOT)))
                    .map(row -> new Candidate(DigSource.GENRE_CATALOG, List.of(row.song()), DigReasonDto.ofSeedGenre(
                            seed.ref(), seed.kind(), seed.rating(), genreLabel(row.genre()))))
                    .toList(), context, "domestic-genre:" + seed.artistId()));
        }
        return candidates;
    }

    private List<DomesticMateRow> domesticMates(DigContext context, Collection<Long> seedArtistIds, Set<Long> known,
            int perLabel) {
        return repository.findDomesticLabelMates(context.userId(), seedArtistIds, known,
                normalizedLabels(properties.indieDistributors()), normalizedLabels(properties.domesticLabels()),
                context.skipSince(), context.salt(), perLabel);
    }

    private Set<Long> domesticOf(Collection<Long> itunesArtistIds) {
        return repository.findDomesticItunesArtistIds(itunesArtistIds, normalizedLabels(properties.domesticLabels()));
    }

    // 아티스트(iTunes ID)마다 같은 장르로 볼 이름(소문자)
    private Map<Long, Set<String>> namedGenres(Collection<Long> itunesArtistIds) {
        Map<Long, Set<String>> names = new LinkedHashMap<>();
        mainGenres(itunesArtistIds).forEach((itunesArtistId, genres) ->
                names.put(itunesArtistId, new HashSet<>(genres.groupNames())));
        return names;
    }

    // 아티스트(iTunes ID)마다 주요 장르. 화면에 쓸 이름이 없는 장르(Worldwide, Holiday 등)는
    // 닮았다는 근거가 되기 어렵고 주간 디깅에 저장할 수도 없어 제외
    private Map<Long, SeedGenres> mainGenres(Collection<Long> itunesArtistIds) {
        Map<Long, SeedGenres> genresByArtist = new LinkedHashMap<>();
        repository.findGenresByArtist(itunesArtistIds).forEach((itunesArtistId, genres) -> {
            SeedGenres named = SeedGenres.of(genres.stream()
                    .filter(genre -> genreGroup(genre.genre()).isPresent()
                            || AppleSubgenre.findByItunesName(genre.genre()).isPresent())
                    .toList());
            if (!named.families().isEmpty()) {
                genresByArtist.put(itunesArtistId, named);
            }
        });
        return genresByArtist;
    }

    private static Set<String> union(Collection<Set<String>> sets) {
        return sets.stream().flatMap(Set::stream).collect(Collectors.toSet());
    }

    private static Long seedOf(Candidate candidate) {
        return candidate.reason().seedArtist().itunesArtistId();
    }

    private static Map<Long, List<Candidate>> bySeed(List<Candidate> candidates) {
        return candidates.stream().collect(Collectors.groupingBy(DigCandidateFinder::seedOf));
    }

    // 처음 쓰일 때 한 번만 조회
    static <T> Supplier<T> memoized(Supplier<T> supplier) {
        return new Supplier<>() {
            private T value;

            @Override
            public T get() {
                if (value == null) {
                    value = supplier.get();
                }
                return value;
            }
        };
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

    // 아티스트 화면에서 고른 시드와 비슷한 아티스트의 곡. 시드 자신은 제외.
    // 시드의 비슷한 아티스트 목록을 먼저 쓰고, 다른 아티스트가 시드를 비슷한 아티스트로 둔 역방향 연결이 뒤를 채움.
    // 열한 번째부터의 비슷한 아티스트와 한 다리 건넌 아티스트는 다음 판에, 먼 연결(SimilarLinks)은 다른 출처를 다 쓴 뒤에
    // 쓰도록 따로 돌려줌
    public SeedArtistCandidates seedArtist(DigContext context, Artist seed, double featuredRatio) {
        SimilarLinks allLinks = similarLinks(Map.of(seed.getId(), seed.getItunesArtistId()));
        List<LinkRow> links = allLinks.close().stream().limit(ArtistSimilarSyncService.LINKED_TARGET).toList();
        List<Long> distantIds = allLinks.distant().stream()
                .map(LinkRow::artistId)
                .distinct()
                .limit(ArtistSimilarSyncService.LINKED_TARGET)
                .toList();
        Set<Long> artistIds = links.stream().map(LinkRow::artistId).collect(Collectors.toCollection(HashSet::new));
        // 서로 꼽는 아티스트는 역방향에도 나오므로 앞에서 고른 수만큼 더 읽음. 열한 번째부터의 서로 꼽는 아티스트는 여기서 이어짐
        List<LinkRow> reverse = repository
                .findReverseLinks(seed.getId(), seed.getMusicbrainzId(), 2 * ArtistSimilarSyncService.LINKED_TARGET)
                .stream()
                .filter(link -> !artistIds.contains(link.artistId()))
                .limit(ArtistSimilarSyncService.LINKED_TARGET)
                .toList();
        ArtistRef ref = ref(seed);
        ReasonOf reason = artistId -> DigReasonDto.ofSeed(ref, DigSeedKind.SEED, null);
        List<Candidate> candidates = new ArrayList<>(shuffled(
                fromDigTracks(context, artistIds, featuredRatio, DigSource.SIMILAR_ARTIST, reason),
                context, DigSource.SIMILAR_ARTIST));
        candidates.addAll(shuffled(fromDigTracks(context, reverse.stream().map(LinkRow::artistId).toList(),
                featuredRatio, DigSource.SIMILAR_ARTIST, reason), context, "reverse"));
        // 시드의 수집 사슬은 순위가 앞선 LINKED_TARGET명까지만 모음. 그 뒤의 연결은 이웃으로 함께 요청하고 기다리지는 않음
        Predicate<LinkRow> inChain = link -> link.rank() <= ArtistSimilarSyncService.LINKED_TARGET;
        boolean pending = Stream.concat(Stream.concat(allLinks.close().stream(), allLinks.distant().stream())
                        .filter(inChain), reverse.stream())
                .anyMatch(link -> isPending(link.digStatus()));
        List<Long> pendingNeighbors = Stream.concat(reverse.stream(), links.stream().filter(inChain.negate()))
                .filter(link -> isPending(link.digStatus()))
                .map(LinkRow::artistId)
                .toList();
        List<Long> farIds = allLinks.close().stream()
                .skip(ArtistSimilarSyncService.LINKED_TARGET)
                .map(LinkRow::artistId)
                .toList();
        List<LinkRow> near = Stream.concat(allLinks.close().stream(), reverse.stream()).toList();
        return new SeedArtistCandidates(candidates, pending, pendingNeighbors,
                memoized(() -> shuffled(fromDigTracks(context, farIds, featuredRatio, DigSource.SIMILAR_ARTIST,
                        reason), context, "seed-far")),
                memoized(() -> secondHop(context, seed, near, featuredRatio)),
                () -> shuffled(fromDigTracks(context, distantIds, featuredRatio, DigSource.SIMILAR_ARTIST, reason),
                        context, "distant"));
    }

    // 비슷한 아티스트가 비슷하다고 꼽은 아티스트의 곡. 관계가 가까운 순서 그대로.
    // 장르가 다른 아티스트를 거치면 한 다리 건넌 뒤에는 시드와 관계없는 곡이 되므로(래퍼 → 아이돌 → 다른 아이돌)
    // 거쳐 가는 아티스트와 도착한 아티스트 모두 시드와 장르가 맞아야 함
    private List<Candidate> secondHop(DigContext context, Artist seed, List<LinkRow> near, double featuredRatio) {
        Set<Long> compared = near.stream().map(LinkRow::itunesArtistId).collect(Collectors.toCollection(HashSet::new));
        compared.add(seed.getItunesArtistId());
        Map<Long, SeedGenres> nearGenres = genresOf(compared);
        SeedGenres seedGenres = nearGenres.get(seed.getItunesArtistId());
        Set<Long> viaIds = near.stream()
                .filter(link -> seedGenres.overlaps(nearGenres.get(link.itunesArtistId())))
                .map(LinkRow::artistId)
                .collect(Collectors.toSet());
        List<SecondHopRow> rows = repository.findSecondHopArtists(seed.getId(), viaIds, SECOND_HOP_ARTISTS);
        Map<Long, SeedGenres> genres = genresOf(rows.stream().map(SecondHopRow::itunesArtistId)
                .collect(Collectors.toSet()));
        List<SecondHopRow> sameGenre = rows.stream()
                .filter(row -> seedGenres.overlaps(genres.get(row.itunesArtistId())))
                .toList();
        Map<Long, List<SongRef>> songs = digTracks(context, sameGenre.stream().map(SecondHopRow::artistId).toList(),
                featuredRatio);
        ArtistRef ref = ref(seed);
        return sameGenre.stream()
                .filter(row -> songs.containsKey(row.artistId()))
                .map(row -> new Candidate(DigSource.SIMILAR_OF_SIMILAR, songs.get(row.artistId()),
                        DigReasonDto.ofSecondHop(ref, new ArtistRef(row.viaName(), row.viaItunesArtistId()))))
                .toList();
    }

    // 이 시드에서 시작한 디깅에 이미 나온 아티스트. 나온 지 오래된 순이고, 넘긴 곡이 다시 후보가 되는 기간까지만 셈
    public List<ShownArtistRow> shownArtists(DigContext context, Artist seed) {
        return repository.findShownArtists(context.userId(), seed.getId(), context.skipSince());
    }

    static boolean isLiked(ShownArtistRow row) {
        return row.saved() || isHighlyRated(row);
    }

    private static boolean isHighlyRated(ShownArtistRow row) {
        return row.ratingHalf() != null && row.ratingHalf() >= HIGH_RATING_HALF;
    }

    // 이미 나온 아티스트 가운데 곡을 담았거나 높게 평가한 아티스트의 다른 곡. 받은 순서 그대로이고 별점이 있으면 별점이 근거
    public List<Candidate> likedAgain(DigContext context, List<ShownArtistRow> shown, double featuredRatio) {
        Map<Long, Seed> liked = new LinkedHashMap<>();
        shown.stream().filter(row -> row.artistId() != null && isLiked(row)).forEach(row -> {
            boolean rated = isHighlyRated(row);
            liked.put(row.artistId(), new Seed(row.artistId(), row.itunesArtistId(), row.name(),
                    rated ? DigSeedKind.RATING : DigSeedKind.DIG_SAVE,
                    rated ? RatingScale.fromHalf(row.ratingHalf()) : null));
        });
        Map<Long, List<SongRef>> songs = digTracks(context, liked.keySet(), featuredRatio);
        return liked.values().stream()
                .filter(artist -> songs.containsKey(artist.artistId()))
                .map(artist -> new Candidate(DigSource.KNOWN_ARTIST, songs.get(artist.artistId()),
                        DigReasonDto.ofSeed(artist.ref(), artist.kind(), artist.rating())))
                .toList();
    }

    // 시드와 같은 레이블·인디 유통사 아티스트의 곡. 비슷한 아티스트가 모자랄 때의 대체 출처
    public SeedArtistCandidates seedLabelMates(DigContext context, Artist seed, double featuredRatio,
            Collection<String> distributors, Collection<String> largeDistributors) {
        List<LabelMateRow> mates = repository.findLabelMates(seed.getId(), normalizedLabels(distributors),
                normalizedLabels(largeDistributors), context.salt(), LABEL_MATES);
        ArtistRef ref = ref(seed);
        Map<Long, LabelMateRow> byArtist = new LinkedHashMap<>();
        mates.forEach(mate -> byArtist.putIfAbsent(mate.artistId(), mate));
        List<Candidate> candidates = fromDigTracks(context, byArtist.keySet(), featuredRatio, DigSource.LABEL_MATE,
                artistId -> {
                    LabelMateRow mate = byArtist.get(artistId);
                    return DigReasonDto.ofSeedLabel(ref, DigSeedKind.SEED, null,
                            new LabelRef(mate.labelName(), mate.kind()));
                });
        List<Long> pendingNeighbors = mates.stream()
                .filter(mate -> isPending(mate.digStatus()))
                .map(LabelMateRow::artistId)
                .toList();
        return new SeedArtistCandidates(shuffled(candidates, context, DigSource.LABEL_MATE),
                !pendingNeighbors.isEmpty(), pendingNeighbors);
    }

    // 레이블·한국 장르·한글 표기로 본 국내 아티스트 여부
    public boolean isDomestic(Artist seed, Collection<String> domesticLabels) {
        return !repository.findDomesticItunesArtistIds(List.of(seed.getItunesArtistId()),
                normalizedLabels(domesticLabels)).isEmpty();
    }

    // 아티스트 후보(비슷한 아티스트·같은 레이블) 가운데 국내 아티스트의 것만. 후보의 곡은 모두 같은 아티스트
    public List<Candidate> domesticArtists(List<Candidate> candidates, Collection<String> domesticLabels) {
        Set<Long> itunesArtistIds = candidates.stream()
                .map(DigCandidateFinder::artistOf)
                .filter(Objects::nonNull)
                .collect(Collectors.toSet());
        Set<Long> domestic = repository.findDomesticItunesArtistIds(itunesArtistIds,
                normalizedLabels(domesticLabels));
        return candidates.stream()
                .filter(candidate -> {
                    Long itunesArtistId = artistOf(candidate);
                    return itunesArtistId != null && domestic.contains(itunesArtistId);
                })
                .toList();
    }

    private static Long artistOf(Candidate candidate) {
        return candidate.songs().isEmpty() ? null : candidate.songs().get(0).itunesArtistId();
    }

    // 시드 곡을 높게 평가한 다른 사람들이 높게 평가한 곡. 그런 사람이 많은 곡부터 그대로.
    // domesticLabels가 있으면 국내 곡만
    public List<Candidate> seedFans(DigContext context, Artist seed, Collection<String> domesticLabels) {
        ArtistRef ref = ref(seed);
        return repository.findFanRatings(context.userId(), seed.getItunesArtistId(), HIGH_RATING_HALF,
                        domesticLabels == null ? null : normalizedLabels(domesticLabels), context.skipSince(),
                        FAN_ROWS).stream()
                .map(row -> new Candidate(DigSource.FAN_RATING, List.of(row.song()),
                        DigReasonDto.ofSeedFans(ref, row.fans())))
                .toList();
    }

    // 시드와 같은 장르로 볼 이름(소문자). 대체 출처에서 장르가 맞는 곡을 먼저 고를 때 쓰고, 시드의 장르를 모르면 빈 값
    public Set<String> seedGenreNames(Artist seed) {
        return SeedGenres.of(repository.findGenres(seed.getItunesArtistId())).groupNames();
    }

    // 시드와 같은 장르의 다른 아티스트 곡. 좁은 조건부터 단계마다 한 묶음이고, 뒤 단계는 앞 단계로 자리가 차지 않을 때만 조회.
    // 시드 곡에 가장 많이 붙은 갈래 하나로 찾고, domesticLabels가 있으면 주요 갈래 전부(예: 록·힙합)의 국내 곡.
    // 근거에는 곡 자신의 장르
    public List<Supplier<List<Candidate>>> seedGenre(DigContext context, Artist seed,
            Collection<String> domesticLabels) {
        Supplier<List<GenreSongFilter>> filters = memoized(() -> genreFilters(seed, domesticLabels));
        return IntStream.range(0, GENRE_STAGES).<Supplier<List<Candidate>>>mapToObj(stage -> () ->
                stage < filters.get().size() ? seedGenreSongs(context, seed, filters.get().get(stage), stage)
                        : List.of()).toList();
    }

    // 이름이 묶음과 같아 조건이 겹치는 단계는 하나로
    private List<GenreSongFilter> genreFilters(Artist seed, Collection<String> domesticLabels) {
        SeedGenres genres = SeedGenres.of(repository.findGenres(seed.getItunesArtistId()));
        Set<String> labels = domesticLabels == null ? null : normalizedLabels(domesticLabels);
        SeedGenres used = labels == null ? genres.main() : genres;
        if (used.families().isEmpty()) {
            return List.of();
        }
        Set<GenreSongFilter> filters = new LinkedHashSet<>();
        Integer year = repository.findMedianReleaseYears(List.of(seed.getItunesArtistId()))
                .get(seed.getItunesArtistId());
        if (year != null) {
            YearRange era = new YearRange(year - ERA_YEARS, year + ERA_YEARS);
            filters.add(new GenreSongFilter(used.exactNames(), seed.getItunesArtistId(), labels, era));
            filters.add(new GenreSongFilter(used.groupNames(), seed.getItunesArtistId(), labels, era));
        }
        filters.add(new GenreSongFilter(used.exactNames(), seed.getItunesArtistId(), labels, null));
        filters.add(new GenreSongFilter(used.groupNames(), seed.getItunesArtistId(), labels, null));
        return List.copyOf(filters);
    }

    private List<Candidate> seedGenreSongs(DigContext context, Artist seed, GenreSongFilter filter, int stage) {
        ArtistRef ref = ref(seed);
        List<Candidate> candidates = sameEra(filter.years(), repository.findGenreSongs(context.userId(), filter,
                        context.skipSince(), context.salt(), GENRE_ROWS)).stream()
                .map(row -> new Candidate(DigSource.GENRE_CATALOG, List.of(row.song()),
                        DigReasonDto.ofSeedGenre(ref, DigSeedKind.SEED, null, genreLabel(row.genre()))))
                .toList();
        return shuffled(candidates, context, (filter.domesticLabels() == null ? "genre:" : "domestic-genre:") + stage);
    }

    // 1965년 공연 음원이 2018년 곡으로 적히는 재발매가 흔해, 그 아티스트의 다른 곡도 같은 시기여야 활동 시기가 가까운 곡으로 봄
    private List<ChartRow> sameEra(YearRange years, List<ChartRow> rows) {
        if (years == null) {
            return rows;
        }
        Map<Long, Integer> medians = repository.findMedianReleaseYears(rows.stream()
                .map(row -> row.song().itunesArtistId())
                .filter(Objects::nonNull)
                .collect(Collectors.toSet()));
        return rows.stream()
                .filter(row -> {
                    Integer median = row.song().itunesArtistId() == null ? null
                            : medians.get(row.song().itunesArtistId());
                    return median == null || years.contains(median);
                })
                .toList();
    }

    // 선호 장르로 묶이는 iTunes 장르는 그 묶음 전체(예: KR 스토어의 "록"과 기본 스토어의 "Rock")로 찾고 우리 장르 이름으로 표시.
    // 묶음 밖 장르(예: Korean Rock)는 그 표기 하나로만 찾고, 하위 장르 이름표가 있으면 그 이름(한국 록)으로 표시
    static Optional<PreferredGenre> genreGroup(String itunesGenre) {
        String lower = itunesGenre.toLowerCase(Locale.ROOT);
        return Arrays.stream(PreferredGenre.values())
                .filter(genre -> CatalogFilters.itunesGenreNames(genre).contains(lower))
                .findFirst();
    }

    static List<String> genreNames(String itunesGenre) {
        return genreGroup(itunesGenre).map(CatalogFilters::itunesGenreNames)
                .orElseGet(() -> List.of(itunesGenre.toLowerCase(Locale.ROOT)));
    }

    private static String genreLabel(String itunesGenre) {
        return genreGroup(itunesGenre).map(PreferredGenre::getLabel)
                .or(() -> AppleSubgenre.findByItunesName(itunesGenre).map(AppleSubgenre::getLabel))
                .orElse(itunesGenre);
    }

    // 레이블 표에는 정규화 이름으로 저장돼 설정 값도 같은 규칙으로
    private static Set<String> normalizedLabels(Collection<String> names) {
        return names.stream().map(ArtistNames::normalize)
                .filter(name -> !name.isEmpty())
                .collect(Collectors.toSet());
    }

    private static ArtistRef ref(Artist seed) {
        return new ArtistRef(seed.getName(), seed.getItunesArtistId());
    }

    private static boolean isPending(String digStatus) {
        return ArtistImageStatus.PENDING.name().equals(digStatus);
    }

    // 팔로우한 사람이 최근 90일 안에 높게 평가한 곡. 근거에는 최근에 평가한 사람부터 두 명과 전체 인원
    public List<Candidate> friendRatings(DigContext context) {
        return shuffled(friendRatings(context, FRIEND_DAYS), context, DigSource.FRIEND_RATING);
    }

    // friendRatings 가운데 내 취향에 맞는 곡만. 내 취향 디깅과 주간 디깅의 보충
    public List<Candidate> tasteFriendRatings(DigContext context, SeedSet seeds) {
        return inMyTaste(friendRatings(context), context, seeds);
    }

    // 팔로우한 사람이 최근 days일 안에 높게 평가한 곡 가운데 내 취향에 맞는 곡을 섞지 않고 가장 최근 평가 순으로.
    // 주간 디깅의 이번 주 친구 평가
    public List<Candidate> recentFriendRatings(DigContext context, SeedSet seeds, int days) {
        return inMyTaste(friendRatings(context, days), context, seeds);
    }

    // 내가 좋아하는 장르이면서 모르는 아티스트의 곡만. 좋아하는 장르를 아직 모르면 견줄 것이 없어 아는 아티스트만 뺌
    private List<Candidate> inMyTaste(List<Candidate> candidates, DigContext context, SeedSet seeds) {
        if (candidates.isEmpty()) {
            return candidates;
        }
        Set<String> liked = likedGenreNames(context, seeds);
        return restrict(candidates, liked.isEmpty() ? null : liked, seeds.known());
    }

    // 고른 선호 장르와 시드 아티스트의 주요 장르에 드는 iTunes 이름(소문자).
    // iTunes가 같은 밴드에도 섞어 붙이는 록과 얼터너티브/인디는 한쪽만 좋아해도 둘 다
    private Set<String> likedGenreNames(DigContext context, SeedSet seeds) {
        Set<String> names = new HashSet<>();
        Set<PreferredGenre> liked = EnumSet.noneOf(PreferredGenre.class);
        liked.addAll(preferredGenres(context));
        Set<Long> seedIds = Stream.of(seeds.forSimilar(), seeds.forKnown())
                .flatMap(List::stream)
                .map(Seed::itunesArtistId)
                .collect(Collectors.toSet());
        mainGenres(seedIds).values().stream().flatMap(genres -> genres.families().stream())
                .forEach(family -> PreferredGenre.findByCode(family.key()).ifPresentOrElse(liked::add,
                        () -> family.names().forEach(name -> names.add(name.toLowerCase(Locale.ROOT)))));
        if (liked.contains(PreferredGenre.ROCK) || liked.contains(PreferredGenre.ALTERNATIVE)) {
            liked.add(PreferredGenre.ROCK);
            liked.add(PreferredGenre.ALTERNATIVE);
        }
        liked.forEach(genre -> names.addAll(lowerNames(genre)));
        return names;
    }

    // 곡마다 묶어도 쿼리의 최근 평가 순서 유지
    private List<Candidate> friendRatings(DigContext context, int days) {
        List<FriendRatingRow> rows = repository.findFriendRatings(context.userId(), HIGH_RATING_HALF,
                context.now().minusDays(days), context.skipSince(), FRIEND_ROWS);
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
        return candidates;
    }

    // 팔로우하지 않은 취향 이웃이 아주 높게 평가한 곡. 근거에는 그 곡을 평가한 이웃 가운데 가장 가까운 한 명과 전체 인원
    public List<Candidate> tasteNeighbors(DigContext context) {
        List<NeighborRatingRow> rows = repository.findNeighborRatings(context.userId(),
                tasteProperties.digMinPercent(), tasteProperties.digNeighbors(),
                RatingScale.toHalf(tasteProperties.digMinRating()), context.skipSince(), NEIGHBOR_ROWS);
        Map<Long, List<NeighborRatingRow>> bySong = rows.stream()
                .collect(Collectors.groupingBy(row -> row.song().songId(), LinkedHashMap::new, Collectors.toList()));
        List<Candidate> candidates = new ArrayList<>();
        for (List<NeighborRatingRow> ratings : bySong.values()) {
            NeighborRatingRow closest = ratings.get(0);
            UserRef user = new UserRef(closest.userId(), closest.username(),
                    RatingScale.fromHalf(closest.ratingHalf()), closest.matchPercent());
            candidates.add(new Candidate(DigSource.TASTE_NEIGHBOR, List.of(closest.song()),
                    DigReasonDto.ofUsers(List.of(user), ratings.size())));
        }
        return shuffled(candidates, context, DigSource.TASTE_NEIGHBOR);
    }

    public List<Candidate> listNeighbors(DigContext context) {
        List<Candidate> candidates = repository
                .findListNeighbors(context.userId(), HIGH_RATING_HALF, context.skipSince(), LIST_ROWS).stream()
                .map(row -> new Candidate(DigSource.LIST_NEIGHBOR, List.of(row.song()),
                        DigReasonDto.ofList(new ListRef(row.listId(), row.listTitle()))))
                .collect(Collectors.toCollection(ArrayList::new));
        return shuffled(candidates, context, DigSource.LIST_NEIGHBOR);
    }

    public List<PreferredGenre> preferredGenres(DigContext context) {
        return repository.findPreferredGenres(context.userId()).stream()
                .map(PreferredGenre::findByCode)
                .flatMap(Optional::stream)
                .toList();
    }

    // 내 선호 장르에 속하는 차트 곡. 근거에는 곡이 속한 선호 장르 이름. 차트에 없는 곡은 이 소스로 내지 않음
    public List<Candidate> preferredGenreCharts(DigContext context) {
        return genreCharts(context, preferredGenres(context));
    }

    // 주어진 장르에 속하는 차트 곡. 근거에는 곡이 속한 장르 이름
    public List<Candidate> genreCharts(DigContext context, Collection<PreferredGenre> genres) {
        Map<String, String> labelByGenre = labelsByItunesGenre(genres);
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

    // 장르별 인기곡 목록(미국 스토어 장르 피드)의 곡. 근거에는 목록의 장르 이름
    public List<Candidate> genreTop(DigContext context, Collection<PreferredGenre> genres) {
        List<Candidate> candidates = repository.findGenreTopSongs(context.userId(),
                        genres.stream().map(PreferredGenre::name).toList(), context.skipSince(),
                        GENRE_TOP_ROWS * Math.max(1, genres.size())).stream()
                .map(row -> new Candidate(DigSource.GENRE_TOP, List.of(row.song()),
                        DigReasonDto.ofGenre(PreferredGenre.findByCode(row.genre())
                                .map(PreferredGenre::getLabel).orElse(row.genre()))))
                .collect(Collectors.toCollection(ArrayList::new));
        return shuffled(candidates, context, DigSource.GENRE_TOP);
    }

    // 시드와 하위 장르가 같은 모르는 아티스트의 대표곡. 근거에는 하위 장르 이름.
    // 여러 시드·하위 장르에 걸치면 앞선 시드를 근거로 쓰고, 한 시드 안에서는 번호가 큰 장르를 먼저 씀
    // (K-Pop·J-Pop처럼 번호가 작은 장르는 상위 장르만큼 넓어 근거로 약함).
    // genre가 있으면 그 선호 장르에 드는 하위 장르와 곡만
    public List<Candidate> subgenreArtists(DigContext context, SeedSet seeds, double featuredRatio,
            PreferredGenre genre) {
        Map<Long, List<Integer>> owned = repository.findSubgenres(
                seeds.forSimilar().stream().map(Seed::itunesArtistId).toList());
        Map<Seed, List<AppleSubgenre>> subgenresBySeed = new LinkedHashMap<>();
        for (Seed seed : seeds.forSimilar()) {
            subgenresBySeed.put(seed, owned.getOrDefault(seed.itunesArtistId(), List.of()).stream()
                    .map(AppleSubgenre::findById)
                    .flatMap(Optional::stream)
                    .filter(subgenre -> genre == null || subgenre.getPreferredGenre() == genre)
                    .sorted(Comparator.comparing(AppleSubgenre::getId).reversed())
                    .toList());
        }
        Set<Integer> subgenreIds = subgenresBySeed.values().stream().flatMap(List::stream).map(AppleSubgenre::getId)
                .collect(Collectors.toCollection(TreeSet::new));
        if (subgenreIds.isEmpty()) {
            return List.of();
        }
        // 하위 장르가 많으면 장르마다 조금씩만. 한 판에 쓰는 수는 정해져 있음
        int perSubgenre = Math.max(MIN_PER_SUBGENRE, Math.min(MAX_PER_SUBGENRE, SUBGENRE_POOL / subgenreIds.size()));
        Map<Integer, List<Long>> artistsBySubgenre = repository.findSubgenreArtists(context.userId(), subgenreIds,
                seeds.known(), context.skipSince(), context.salt(), perSubgenre);
        Map<Long, DigReasonDto> reasons = new LinkedHashMap<>();
        subgenresBySeed.forEach((seed, subgenres) -> subgenres.forEach(subgenre -> artistsBySubgenre
                .getOrDefault(subgenre.getId(), List.of())
                .forEach(artistId -> reasons.putIfAbsent(artistId, DigReasonDto.ofSeedGenre(seed.ref(), seed.kind(),
                        seed.rating(), subgenre.getLabel())))));

        // 곡 조회를 줄이려고 섞은 뒤 한 판에 넉넉한 만큼만
        List<Long> artistIds = new ArrayList<>(reasons.keySet());
        Collections.shuffle(artistIds, context.random("subgenre-artists"));
        List<Candidate> candidates = fromDigTracks(context, artistIds.stream().limit(SUBGENRE_ARTISTS).toList(),
                featuredRatio, DigSource.SUBGENRE_ARTIST, reasons::get);
        return shuffled(genre == null ? candidates : restrict(candidates, lowerNames(genre), Set.of()), context,
                DigSource.SUBGENRE_ARTIST);
    }

    // 선호 장르의 iTunes 이름과 그 선호 장르에 드는 하위 장르의 이름. 모두 소문자
    private static Set<String> lowerNames(PreferredGenre genre) {
        return Stream.concat(CatalogFilters.itunesGenreNames(genre).stream(), Arrays.stream(AppleSubgenre.values())
                        .filter(subgenre -> subgenre.getPreferredGenre() == genre)
                        .flatMap(subgenre -> Stream.of(subgenre.getItunesName(), subgenre.getKoreanItunesName()))
                        .map(name -> name.toLowerCase(Locale.ROOT)))
                .collect(Collectors.toSet());
    }

    // 직접 고르기의 마지막 보충. DB에 저장된 그 장르 곡 가운데 평가가 많고 높은 곡과 날마다 다른 아티스트의 대표곡.
    // 근거에는 곡이 속한 장르 이름
    public List<Candidate> genreCatalog(DigContext context, Collection<PreferredGenre> genres) {
        Map<String, String> labelByGenre = labelsByItunesGenre(genres);
        List<Candidate> candidates = repository.findGenreSongs(context.userId(),
                        new GenreSongFilter(labelByGenre.keySet(), null, null, null), context.skipSince(),
                        context.salt(), GENRE_ROWS).stream()
                .map(row -> new Candidate(DigSource.GENRE_CATALOG, List.of(row.song()),
                        DigReasonDto.ofGenre(labelByGenre.get(row.genre().toLowerCase(Locale.ROOT)))))
                .collect(Collectors.toCollection(ArrayList::new));
        return shuffled(candidates, context, DigSource.GENRE_CATALOG);
    }

    // 직접 고르기 거르기. lowerGenres가 있으면 그 장르(소문자 iTunes 장르명) 곡만, excludedItunesArtistIds의 아티스트 곡은 뺌.
    // 후보의 곡이 모두 빠지면 후보도 빠짐
    public List<Candidate> restrict(List<Candidate> candidates, Set<String> lowerGenres,
            Set<Long> excludedItunesArtistIds) {
        List<Candidate> kept = new ArrayList<>();
        for (Candidate candidate : candidates) {
            List<SongRef> songs = candidate.songs().stream()
                    .filter(song -> song.itunesArtistId() == null
                            || !excludedItunesArtistIds.contains(song.itunesArtistId()))
                    .filter(song -> lowerGenres == null
                            || song.genre() != null && lowerGenres.contains(song.genre().toLowerCase(Locale.ROOT)))
                    .toList();
            if (!songs.isEmpty()) {
                kept.add(new Candidate(candidate.source(), songs, candidate.reason()));
            }
        }
        return kept;
    }

    // 소문자 iTunes 장르명 → 우리 장르 이름. 여러 장르에 걸친 표기는 앞선 장르로
    private static Map<String, String> labelsByItunesGenre(Collection<PreferredGenre> genres) {
        Map<String, String> labelByGenre = new LinkedHashMap<>();
        genres.forEach(genre -> CatalogFilters.itunesGenreNames(genre)
                .forEach(name -> labelByGenre.putIfAbsent(name, genre.getLabel())));
        return labelByGenre;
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

    private List<Candidate> fromDigTracks(DigContext context, Collection<Long> artistIds, double featuredRatio,
            DigSource source, ReasonOf reasonOf) {
        List<Candidate> candidates = new ArrayList<>();
        digTracks(context, artistIds, featuredRatio).forEach((artistId, songs) ->
                candidates.add(new Candidate(source, songs, reasonOf.reason(artistId))));
        return candidates;
    }

    // 한 세션에 같은 아티스트는 한 곡이라 아티스트마다 후보 하나. 대표곡과 수록곡 중 어느 쪽을 먼저 볼지는 비율로 정하고,
    // 그쪽에 남은 곡이 없으면 다른 쪽 곡이 이어서 나옴
    private Map<Long, List<SongRef>> digTracks(DigContext context, Collection<Long> artistIds, double featuredRatio) {
        Map<Long, List<DigTrackRow>> byArtist = repository
                .findDigTracks(artistIds, context.userId(), context.skipSince()).stream()
                .collect(Collectors.groupingBy(DigTrackRow::artistId, LinkedHashMap::new, Collectors.toList()));
        Map<Long, List<SongRef>> songs = new LinkedHashMap<>();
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
            songs.put(artistId, ordered);
        });
        return songs;
    }

    private static List<Candidate> shuffled(List<Candidate> candidates, DigContext context, DigSource source) {
        return shuffled(candidates, context, source.name());
    }

    private static List<Candidate> shuffled(List<Candidate> candidates, DigContext context, String key) {
        List<Candidate> copy = new ArrayList<>(candidates);
        Collections.shuffle(copy, context.random(key));
        return copy;
    }

    private static Seed seed(SeedRow row) {
        BigDecimal rating = row.ratingHalf() == null ? null : RatingScale.fromHalf(row.ratingHalf());
        return new Seed(row.artistId(), row.itunesArtistId(), row.name(), DigSeedKind.valueOf(row.kind()), rating);
    }

    private static Seed savedSeed(SavedSeedRow row) {
        return new Seed(row.artistId(), row.itunesArtistId(), row.name(), DigSeedKind.DIG_SAVE, null);
    }
}
