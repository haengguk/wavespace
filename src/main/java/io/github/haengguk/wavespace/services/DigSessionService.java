package io.github.haengguk.wavespace.services;

import io.github.haengguk.wavespace.config.DigPreferenceProperties;
import io.github.haengguk.wavespace.config.DigSessionProperties;
import io.github.haengguk.wavespace.dto.DigCardDto;
import io.github.haengguk.wavespace.dto.DigReasonDto;
import io.github.haengguk.wavespace.dto.DigReasonDto.ArtistRef;
import io.github.haengguk.wavespace.dto.DigSessionResponseDto;
import io.github.haengguk.wavespace.dto.DigSongDto;
import io.github.haengguk.wavespace.dto.PreviewTrackResponseDto;
import io.github.haengguk.wavespace.exceptions.BusinessException;
import io.github.haengguk.wavespace.exceptions.ErrorCode;
import io.github.haengguk.wavespace.models.Artist;
import io.github.haengguk.wavespace.models.DigFamiliarity;
import io.github.haengguk.wavespace.models.DigSeedKind;
import io.github.haengguk.wavespace.models.DigSessionStatus;
import io.github.haengguk.wavespace.models.DigSource;
import io.github.haengguk.wavespace.models.PreferredGenre;
import io.github.haengguk.wavespace.models.Song;
import io.github.haengguk.wavespace.repositories.ArtistRepository;
import io.github.haengguk.wavespace.repositories.DigCandidateRepository.ShownArtistRow;
import io.github.haengguk.wavespace.repositories.DigCandidateRepository.SongRef;
import io.github.haengguk.wavespace.repositories.SongRepository;
import io.github.haengguk.wavespace.services.DigCandidateFinder.Candidate;
import io.github.haengguk.wavespace.services.DigCandidateFinder.DigContext;
import io.github.haengguk.wavespace.services.DigCandidateFinder.SeedArtistCandidates;
import io.github.haengguk.wavespace.services.DigCandidateFinder.SeedSet;
import io.github.haengguk.wavespace.services.PreviewService.SongPreviews;
import io.github.haengguk.wavespace.services.catalog.ArtistDigTrackOnDemandService;
import io.github.haengguk.wavespace.services.catalog.ArtistSimilarSyncService;
import io.github.haengguk.wavespace.services.catalog.ItunesArtistResolver;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Propagation;
import org.springframework.transaction.annotation.Transactional;

import java.time.Clock;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.util.ArrayList;
import java.util.Collection;
import java.util.Collections;
import java.util.Comparator;
import java.util.EnumMap;
import java.util.EnumSet;
import java.util.HashMap;
import java.util.HashSet;
import java.util.Iterator;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.function.Function;
import java.util.function.Predicate;
import java.util.function.Supplier;
import java.util.stream.Collectors;
import java.util.stream.Stream;

// 디깅 세션 조립. 소스별 몫을 먼저 채우고, 모자라면 구성 순서대로 여유 있는 소스가, 그래도 모자라면 폴백이 채움.
// 거듭 넘긴 아티스트는 어느 소스에서 나와도 미뤄 두었다가 폴백으로도 모자랄 때만 맨 뒤에 넣음.
// 미리듣기가 없는 곡을 갈음할 예비 카드까지 고른 뒤 미리듣기 주소를 한 번에 확인
@Service
public class DigSessionService {

    public static final int DEFAULT_SIZE = 12;
    public static final int MAX_SIZE = 20;
    // 미리듣기가 없는 곡을 갈음할 여분
    private static final int SPARE_CARDS = 6;

    // standIn은 이 몫이 모자랄 때 모자란 만큼 먼저 채우는 소스. 몫을 내준 소스에 되돌려 이웃이 없을 때 예전 구성 그대로
    private record Slot(DigSource source, int quota, DigSource standIn) {

        Slot(DigSource source, int quota) {
            this(source, quota, null);
        }
    }

    // 비슷한 아티스트 몫 안에서 먼저 채우는 장수. domesticPools는 비슷한 아티스트 후보를 받아 국내 시드마다 후보 한 벌을 돌려줌
    private record Reserved(int savedCards, int domesticCards,
            Function<List<Candidate>, List<Iterable<Candidate>>> domesticPools) {
    }

    // 내 취향 구성(12장 기준 몫). 취향 이웃 2는 비슷한 아티스트 1·장르 인기곡 1에서 가져온 몫.
    // 같은 소스를 두 줄로 나눠 이웃 곡이 하나뿐이면 장르 인기곡이 나머지를 채움.
    // 친구 평가는 몫이 곧 최대 장수라 다른 소스가 모자라도 더 채우지 않음
    private static final int TASTE_FRIEND_CARDS = 2;
    private static final List<Slot> TASTE_SLOTS = List.of(
            new Slot(DigSource.SIMILAR_ARTIST, 4),
            new Slot(DigSource.FRIEND_RATING, TASTE_FRIEND_CARDS),
            new Slot(DigSource.TASTE_NEIGHBOR, 1, DigSource.SIMILAR_ARTIST),
            new Slot(DigSource.TASTE_NEIGHBOR, 1, DigSource.GENRE_TOP),
            new Slot(DigSource.LIST_NEIGHBOR, 1),
            new Slot(DigSource.KNOWN_ARTIST, 2),
            new Slot(DigSource.GENRE_TOP, 1));
    private static final List<DigSource> TASTE_FALLBACKS = List.of(DigSource.GENRE_CHART, DigSource.CHART);
    // 직접 고르기 · 새로운 곡. 모든 소스에서 모르는 아티스트만이라 차트와 아는 아티스트의 다른 곡은 쓰지 않음
    private static final List<Slot> NEW_SLOTS = List.of(
            new Slot(DigSource.SIMILAR_ARTIST, 5),
            new Slot(DigSource.GENRE_TOP, 2),
            new Slot(DigSource.TASTE_NEIGHBOR, 2, DigSource.GENRE_TOP),
            new Slot(DigSource.FRIEND_RATING, 2),
            new Slot(DigSource.LIST_NEIGHBOR, 1));
    // 직접 고르기 · 친숙한 곡. 아티스트 제한 없음
    private static final List<Slot> FAMILIAR_SLOTS = List.of(
            new Slot(DigSource.KNOWN_ARTIST, 5),
            new Slot(DigSource.GENRE_CHART, 3),
            new Slot(DigSource.FRIEND_RATING, 2),
            new Slot(DigSource.GENRE_TOP, 2));
    // 비슷한 아티스트 후보 가운데 디깅에서 담은 시드의 것만 모은 풀. 섞어 뽑으면 한 장도 안 나올 수 있어 몫의 일부를 먼저 채움
    private static final String SAVED_SIMILAR_POOL = "saved-similar";
    // 시드마다 이름을 붙이는 국내 몫의 풀
    private static final String DOMESTIC_SEED_POOL = "domestic-seed-";
    // 아티스트 시드에서 비슷한 아티스트가 모자랄 때 채우는 순서
    private static final List<DigSource> SEED_FALLBACKS = List.of(DigSource.LABEL_MATE, DigSource.FAN_RATING,
            DigSource.GENRE_CATALOG);
    // 아티스트 시드의 다음 판에서 시드와 관계가 있는 출처. 가까운 순서
    private static final List<DigSource> SEED_RELATED = List.of(DigSource.SIMILAR_ARTIST, DigSource.SIMILAR_OF_SIMILAR,
            DigSource.LABEL_MATE, DigSource.FAN_RATING);
    // 국내 시드의 국내 곡 몫(12장 기준). ListenBrainz 비슷한 아티스트가 해외 감상 기록 위주라 넉넉해도 국내 곡이 빠지는 문제 보완
    private static final int DOMESTIC_QUOTA = 4;
    private static final String DOMESTIC_POOL = "domestic";
    // 아티스트 시드의 다음 판부터, 그 시드의 디깅에서 담았거나 높게 평가한 아티스트의 다른 곡(12장 기준).
    // 새 아티스트를 소개하는 자리가 줄지 않도록 두 장까지만. 낼 카드가 모자랄 때만 더 씀
    private static final int LIKED_AGAIN_QUOTA = 2;
    private static final String LIKED_AGAIN_POOL = "liked-again";
    // 시드와 장르가 다른 같은 레이블·팬 평가의 곡. 드라마 OST 제작사처럼 장르가 섞인 레이블과 팬 한두 명의 취향이
    // 판을 채우지 않도록 같은 장르 곡보다 뒤
    private static final String OTHER_GENRE_POOL = "other-genre";
    // 시드만 비슷하다고 꼽았고 장르도 다른 아티스트. 다른 출처를 다 쓴 뒤의 마지막 자리
    private static final String DISTANT_POOL = "distant";
    // 주간 디깅 구성(15장 기준 절댓값). 맨 앞 몫인 이번 주 친구 평가(지난 7일, 최근 순)는 이름이 다른 풀로 따로 채움.
    // 최근 90일로 넓힌 보충까지 더해도 이 장수까지만
    private static final int WEEKLY_FRIEND_CARDS = 4;
    private static final int WEEKLY_FRIEND_DAYS = 7;
    private static final String WEEKLY_FRIEND_POOL = "weekly-friend";
    private static final List<Slot> WEEKLY_SLOTS = List.of(
            new Slot(DigSource.SIMILAR_ARTIST, 5),
            new Slot(DigSource.KNOWN_ARTIST, 2),
            new Slot(DigSource.LIST_NEIGHBOR, 1),
            new Slot(DigSource.TASTE_NEIGHBOR, 2, DigSource.GENRE_TOP),
            new Slot(DigSource.GENRE_TOP, 1));
    // 친구 평가는 최근 90일로 넓혀 먼저 보충
    private static final List<DigSource> WEEKLY_FALLBACKS = List.of(DigSource.FRIEND_RATING, DigSource.GENRE_CHART,
            DigSource.CHART);

    private final DigCandidateFinder finder;
    private final SongRepository songRepository;
    private final ArtistRepository artistRepository;
    private final PreviewService previewService;
    private final ArtistDigTrackOnDemandService digTrackOnDemand;
    private final ArtistSimilarSyncService similarSync;
    private final ItunesArtistResolver artistResolver;
    private final DigSessionProperties properties;
    private final DigPreferenceProperties preferences;
    private final Clock clock;

    public DigSessionService(DigCandidateFinder finder, SongRepository songRepository,
            ArtistRepository artistRepository, PreviewService previewService,
            ArtistDigTrackOnDemandService digTrackOnDemand, ArtistSimilarSyncService similarSync,
            ItunesArtistResolver artistResolver, DigSessionProperties properties,
            DigPreferenceProperties preferences, Clock clock) {
        this.finder = finder;
        this.songRepository = songRepository;
        this.artistRepository = artistRepository;
        this.previewService = previewService;
        this.digTrackOnDemand = digTrackOnDemand;
        this.similarSync = similarSync;
        this.artistResolver = artistResolver;
        this.properties = properties;
        this.preferences = preferences;
        this.clock = clock;
    }

    // 미리듣기 확인에 외부 호출이 있어 트랜잭션 없이 조회만. 판단 기록은 남기지 않음
    @Transactional(propagation = Propagation.NOT_SUPPORTED)
    public DigSessionResponseDto getTasteSession(Long userId, int size) {
        DigContext context = new DigContext(userId, LocalDateTime.now(clock));
        SeedSet seeds = finder.seeds(context);
        Sources sources = new Sources();
        sources.put(DigSource.SIMILAR_ARTIST,
                finder.similarArtists(context, seeds, properties.featuredRatioUnknown()));
        sources.put(DigSource.FRIEND_RATING, () -> finder.tasteFriendRatings(context, seeds));
        sources.limit(DigSource.FRIEND_RATING, scaled(TASTE_FRIEND_CARDS, size));
        sources.put(DigSource.TASTE_NEIGHBOR, () -> finder.tasteNeighbors(context));
        sources.put(DigSource.LIST_NEIGHBOR, () -> finder.listNeighbors(context));
        sources.put(DigSource.KNOWN_ARTIST,
                () -> finder.knownArtists(context, seeds.forKnown(), properties.featuredRatioKnown()));
        // 선호 장르 인기곡도 비슷한 아티스트처럼 모르는 아티스트의 곡만
        sources.put(DigSource.GENRE_TOP, genreSeats(
                () -> finder.subgenreArtists(context, seeds, properties.featuredRatioUnknown(), null),
                () -> finder.restrict(finder.genreTop(context, finder.preferredGenres(context)), null,
                        seeds.known())));
        sources.put(DigSource.GENRE_CHART, () -> finder.preferredGenreCharts(context));
        sources.put(DigSource.CHART, () -> finder.charts(context));

        Reserved reserved = new Reserved(scaled(savedMinCards(), size), scaled(properties.domesticCards(), size),
                similar -> finder.domesticPools(context, seeds, similar,
                        properties.featuredRatioUnknown(), null));
        List<DigCardDto> cards = assemble(context, sources, TASTE_SLOTS, TASTE_FALLBACKS, reserved, size);
        return new DigSessionResponseDto(cards.isEmpty() ? DigSessionStatus.EMPTY : DigSessionStatus.READY, null,
                null, null, cards);
    }

    // 직접 고르기(장르 × 친숙도). genre가 null이면 장르 전체.
    // 장르를 고르면 장르 인기곡을 뺀 모든 소스를 곡 장르로 거르고, 새로운 곡은 모든 소스에서 아는 아티스트를 뺌.
    // 친숙한 곡에는 모르는 아티스트를 소개하는 하위 장르 카드와 국내 몫을 넣지 않음
    @Transactional(propagation = Propagation.NOT_SUPPORTED)
    public DigSessionResponseDto getPickSession(Long userId, PreferredGenre genre, DigFamiliarity familiarity,
            int size) {
        DigContext context = new DigContext(userId, LocalDateTime.now(clock));
        SeedSet seeds = finder.seeds(context);
        List<PreferredGenre> genres = genre == null ? List.of(PreferredGenre.values()) : List.of(genre);
        Set<String> genreNames = genre == null ? null : Set.copyOf(CatalogFilters.itunesGenreNames(genre));
        boolean fresh = familiarity == DigFamiliarity.NEW;
        Set<Long> excluded = fresh ? seeds.known() : Set.of();
        Function<List<Candidate>, List<Candidate>> inGenre = list -> finder.restrict(list, genreNames, excluded);
        Function<List<Candidate>, List<Candidate>> unknownOnly = list -> finder.restrict(list, null, excluded);

        Sources sources = new Sources();
        sources.put(DigSource.FRIEND_RATING, () -> inGenre.apply(finder.friendRatings(context)));
        Supplier<List<Candidate>> genreTop = () -> unknownOnly.apply(finder.genreTop(context, genres));
        sources.put(DigSource.GENRE_CATALOG, () -> unknownOnly.apply(finder.genreCatalog(context, genres)));
        List<Slot> slots;
        List<DigSource> fallbacks;
        if (fresh) {
            sources.put(DigSource.SIMILAR_ARTIST,
                    finder.similarArtists(context, seeds, properties.featuredRatioUnknownNew()).stream()
                            .<Supplier<List<Candidate>>>map(tier -> () -> inGenre.apply(tier.get()))
                            .toList());
            sources.put(DigSource.GENRE_TOP, genreSeats(
                    () -> finder.subgenreArtists(context, seeds, properties.featuredRatioUnknownNew(), genre), genreTop));
            sources.put(DigSource.LIST_NEIGHBOR, () -> inGenre.apply(finder.listNeighbors(context)));
            sources.put(DigSource.TASTE_NEIGHBOR, () -> inGenre.apply(finder.tasteNeighbors(context)));
            slots = NEW_SLOTS;
            fallbacks = List.of(DigSource.GENRE_CATALOG);
        } else {
            sources.put(DigSource.KNOWN_ARTIST, () -> inGenre.apply(
                    finder.knownArtists(context, seeds.forKnown(), properties.featuredRatioKnownFamiliar())));
            sources.put(DigSource.GENRE_TOP, genreTop);
            sources.put(DigSource.GENRE_CHART, () -> finder.genreCharts(context, genres));
            sources.put(DigSource.CHART, () -> finder.charts(context));
            slots = FAMILIAR_SLOTS;
            // 장르를 골랐으면 장르와 무관한 차트는 거짓 근거가 되므로 장르 전체일 때만
            fallbacks = genre == null ? List.of(DigSource.CHART, DigSource.GENRE_CATALOG)
                    : List.of(DigSource.GENRE_CATALOG);
        }

        // 친숙한 곡에는 비슷한 아티스트 자리가 없어 여기서 정한 장수도 쓰이지 않음
        Reserved reserved = new Reserved(scaled(savedMinCards(), size), scaled(properties.domesticCards(), size),
                similar -> finder.domesticPools(context, seeds, similar,
                        properties.featuredRatioUnknownNew(), genre));
        List<DigCardDto> cards = assemble(context, sources, slots, fallbacks, reserved, size);
        return new DigSessionResponseDto(cards.isEmpty() ? DigSessionStatus.EMPTY : DigSessionStatus.READY, null,
                genre == null ? null : genre.name(), familiarity.name(), cards);
    }

    // 몫을 먼저 채우고, 모자라면 구성 순서대로 여유 있는 소스가, 그래도 모자라면 폴백이 채움
    private List<DigCardDto> assemble(DigContext context, Sources sources, List<Slot> slots,
            List<DigSource> fallbacks, Reserved reserved, int size) {
        Deck deck = new Deck(size + SPARE_CARDS, finder.judgedKeys(context), finder.restingArtistIds(context), sources);
        for (Slot slot : slots) {
            fillQuota(deck, slot, scaled(slot.quota(), size), reserved);
        }
        for (Slot slot : slots) {
            deck.fill(slot.source(), Integer.MAX_VALUE);
        }
        for (DigSource fallback : fallbacks) {
            deck.fill(fallback, Integer.MAX_VALUE);
        }
        deck.fillResting();
        return deal(context, deck, size);
    }

    // 주간 디깅 고르기. 카드로 바꾸기 전 결과라 미리듣기 확인(외부 호출) 없이 DB만 씀.
    // 섞기 기준이 그 주 월요일이라 같은 주에 다시 골라도 같은 결과. excludedKeys는 지난 묶음 곡처럼 더 뺄 곡의 판본 키
    public List<Pick> pickWeekly(Long userId, LocalDate weekStart, Set<String> excludedKeys, int size) {
        DigContext context = new DigContext(userId, LocalDateTime.now(clock), weekStart);
        SeedSet seeds = finder.seeds(context);
        Sources sources = new Sources();
        sources.put(DigSource.SIMILAR_ARTIST,
                finder.similarArtists(context, seeds, properties.featuredRatioUnknown()));
        sources.put(DigSource.KNOWN_ARTIST,
                () -> finder.knownArtists(context, seeds.forKnown(), properties.featuredRatioKnown()));
        sources.put(DigSource.LIST_NEIGHBOR, () -> finder.listNeighbors(context));
        sources.put(DigSource.GENRE_TOP, genreSeats(
                () -> finder.subgenreArtists(context, seeds, properties.featuredRatioUnknown(), null),
                () -> finder.restrict(finder.genreTop(context, finder.preferredGenres(context)), null,
                        seeds.known())));
        sources.put(DigSource.FRIEND_RATING, () -> finder.tasteFriendRatings(context, seeds));
        sources.limit(DigSource.FRIEND_RATING, WEEKLY_FRIEND_CARDS);
        sources.put(DigSource.TASTE_NEIGHBOR, () -> finder.tasteNeighbors(context));
        sources.put(DigSource.GENRE_CHART, () -> finder.preferredGenreCharts(context));
        sources.put(DigSource.CHART, () -> finder.charts(context));

        Reserved reserved = new Reserved(savedMinCards(), properties.domesticCards(),
                similar -> finder.domesticPools(context, seeds, similar,
                        properties.featuredRatioUnknown(), null));
        Set<String> blocked = new HashSet<>(finder.judgedKeys(context));
        blocked.addAll(excludedKeys);
        Deck deck = new Deck(size, blocked, finder.restingArtistIds(context), sources);
        deck.fill(WEEKLY_FRIEND_POOL,
                () -> finder.recentFriendRatings(context, seeds, WEEKLY_FRIEND_DAYS).iterator(), WEEKLY_FRIEND_CARDS);
        for (Slot slot : WEEKLY_SLOTS) {
            fillQuota(deck, slot, slot.quota(), reserved);
        }
        for (Slot slot : WEEKLY_SLOTS) {
            deck.fill(slot.source(), Integer.MAX_VALUE);
        }
        for (DigSource fallback : WEEKLY_FALLBACKS) {
            deck.fill(fallback, Integer.MAX_VALUE);
        }
        deck.fillResting();
        // 소스 순서대로 몰리지 않도록 저장 순서도 섞음
        List<Pick> picks = new ArrayList<>(deck.picked);
        Collections.shuffle(picks, context.random("weekly"));
        return picks;
    }

    // 장르 인기곡 자리. 시드와 하위 장르가 같은 아티스트를 먼저 쓰고, 모자라거나 꺼져 있으면 장르 인기곡
    private List<Supplier<List<Candidate>>> genreSeats(Supplier<List<Candidate>> subgenreArtists,
            Supplier<List<Candidate>> genreTop) {
        return properties.subgenreEnabled() ? List.of(subgenreArtists, genreTop) : List.of(genreTop);
    }

    // 비슷한 아티스트 몫은 국내 몫 → 담은 시드의 최소 장수 → 나머지 순. 국내 몫에서 나온 담은 시드의 카드도 최소 장수에 세고,
    // 몫 자체는 늘지 않음
    private static void fillQuota(Deck deck, Slot slot, int quota, Reserved reserved) {
        int taken = 0;
        if (slot.source() == DigSource.SIMILAR_ARTIST) {
            int before = deck.picked.size();
            taken = fillDomestic(deck, quota, reserved);
            int saved = (int) deck.picked.stream().skip(before)
                    .filter(pick -> pick.reason().seedKind() == DigSeedKind.DIG_SAVE)
                    .count();
            taken += deck.fill(SAVED_SIMILAR_POOL, () -> deck.sources.candidates(DigSource.SIMILAR_ARTIST)
                    .filter(candidate -> candidate.reason().seedKind() == DigSeedKind.DIG_SAVE)
                    .iterator(), Math.min(reserved.savedCards() - saved, quota - taken));
        }
        taken += deck.fill(slot.source(), quota - taken);
        if (slot.standIn() != null && taken < quota) {
            deck.fill(slot.standIn(), quota - taken);
        }
    }

    // 국내 시드가 정해 둔 장수보다 적으면 그 수까지만. 한 시드의 카드만 이어지지 않도록 시드마다 한 장씩 먼저 채우고,
    // 후보가 없는 시드가 있어 남은 자리는 앞선 시드부터 한 번 더 채움
    private static int fillDomestic(Deck deck, int quota, Reserved reserved) {
        if (reserved.domesticCards() == 0) {
            return 0;
        }
        List<Iterable<Candidate>> pools = reserved.domesticPools()
                .apply(deck.sources.first(DigSource.SIMILAR_ARTIST));
        int limit = Math.min(quota, Math.min(reserved.domesticCards(), pools.size()));
        int taken = 0;
        for (int index = 0; index < pools.size(); index++) {
            taken += deck.fill(DOMESTIC_SEED_POOL + index, pools.get(index), Math.min(1, limit - taken));
        }
        for (int index = 0; index < pools.size(); index++) {
            taken += deck.fill(DOMESTIC_SEED_POOL + index, pools.get(index), limit - taken);
        }
        return taken;
    }

    // 담기 전용 자리를 끄면 최소 장수도 없이 예전 구성 그대로
    private int savedMinCards() {
        return preferences.savedSeeds() == 0 ? 0 : preferences.savedMinCards();
    }

    // 아티스트 화면에서 시작한 세션. 이 시드의 디깅에 나온 아티스트가 없으면 첫 판, 있으면 다음 판 구성.
    // 두 구성 모두 국내 시드는 국내 곡 몫을 먼저 채움.
    // 아직 모으는 중이면 즉시 수집에 넣고, 비슷한 아티스트 카드가 10장이 안 되면 PREPARING.
    // 이때 지금까지 고른 카드는 함께 내려 화면이 기다리다 그대로 쓸 수 있게 함
    @Transactional(propagation = Propagation.NOT_SUPPORTED)
    public DigSessionResponseDto getSeedSession(Long userId, Long seedItunesArtistId, int size) {
        Artist seed = findOrRegisterSeed(seedItunesArtistId);
        DigContext context = new DigContext(userId, LocalDateTime.now(clock));
        double ratio = properties.featuredRatioUnknown();
        SeedArtistCandidates similar = finder.seedArtist(context, seed, ratio);
        SeedArtistCandidates labelMates = finder.seedLabelMates(context, seed, ratio, properties.indieDistributors(),
                properties.domesticLabels());
        List<ShownArtistRow> shown = finder.shownArtists(context, seed);
        boolean firstDeck = shown.isEmpty();
        List<Supplier<List<Candidate>>> similarTiers = firstDeck ? List.of(similar::candidates)
                : List.of(similar::candidates, similar.far());
        Sources sources = new Sources();
        sources.put(DigSource.SIMILAR_ARTIST, similarTiers);
        sources.put(DigSource.SIMILAR_OF_SIMILAR, similar.secondHop());
        Supplier<Set<String>> seedGenres = DigCandidateFinder.memoized(() -> finder.seedGenreNames(seed));
        Function<List<Candidate>, List<Candidate>> sameGenre = list -> seedGenres.get().isEmpty() ? list
                : finder.restrict(list, seedGenres.get(), Set.of());
        Supplier<List<Candidate>> fans = DigCandidateFinder.memoized(() -> finder.seedFans(context, seed, null));
        sources.put(DigSource.LABEL_MATE, () -> sameGenre.apply(labelMates.candidates()));
        sources.put(DigSource.FAN_RATING, () -> sameGenre.apply(fans.get()));
        sources.put(DigSource.GENRE_CATALOG, finder.seedGenre(context, seed, null));
        List<String> domesticLabels = properties.domesticLabels();
        boolean domestic = finder.isDomestic(seed, domesticLabels);
        // 관계가 가까운 순서: 국내 비슷한 아티스트(→ 다음 판부터 한 다리 건넌 국내 아티스트) → 같은 레이블 국내 아티스트 →
        // 국내 곡 평가 → 국내 같은 장르
        List<Supplier<List<Candidate>>> domesticStages = new ArrayList<>();
        similarTiers.forEach(tier -> domesticStages.add(() -> finder.domesticArtists(tier.get(), domesticLabels)));
        if (!firstDeck) {
            domesticStages.add(() -> finder.domesticArtists(similar.secondHop().get(), domesticLabels));
        }
        domesticStages.add(() -> sameGenre.apply(finder.domesticArtists(labelMates.candidates(), domesticLabels)));
        domesticStages.add(() -> sameGenre.apply(finder.seedFans(context, seed, domesticLabels)));
        domesticStages.addAll(finder.seedGenre(context, seed, domesticLabels));
        SeedPools pools = new SeedPools(domestic ? inOrder(domesticStages) : List.of(),
                inOrder(List.of(labelMates::candidates, fans)), inOrder(List.of(similar.distant())));

        // 첫 판은 고른 아티스트가 기준이라 다른 디깅에서 거듭 넘긴 아티스트도 쉬게 하지 않음
        Deck deck = new Deck(size + SPARE_CARDS, finder.judgedKeys(context),
                firstDeck ? Set.of() : finder.restingArtistIds(context), sources);
        if (firstDeck) {
            fillFirstSeedDeck(deck, pools, size);
        } else {
            deck.fill(LIKED_AGAIN_POOL, () -> finder.likedAgain(context, shown, ratio).iterator(),
                    scaled(LIKED_AGAIN_QUOTA, size));
            deck.holdBack(shown.stream().map(ShownArtistRow::itunesArtistId).toList());
            deck.limitToQuota(shown.stream().filter(DigCandidateFinder::isLiked).map(ShownArtistRow::itunesArtistId)
                    .toList());
            fillNextSeedDeck(deck, pools, size);
        }
        boolean enoughSimilar = enoughSimilar(deck, size);
        List<DigCardDto> cards = deal(context, deck, size);

        // 시드 자신의 수집 사슬(레이블·MBID·비슷한 아티스트와 그 대표곡)이 남았으면 기다릴 만함. 같은 레이블 이웃의 대표곡은
        // 대체 출처라 모으기만 하고 기다리게 하지 않음
        boolean seedCollecting = similar.pending()
                || similarSync.isUnfinished(seed)
                || seed.getLabelsCheckedAt() == null;
        if (seedCollecting || labelMates.pending()) {
            List<Long> neighbors = new ArrayList<>(similar.pendingNeighborIds());
            labelMates.pendingNeighborIds().stream().filter(id -> !neighbors.contains(id)).forEach(neighbors::add);
            digTrackOnDemand.request(seed.getItunesArtistId(), seed.getName(),
                    neighbors.stream().limit(ArtistSimilarSyncService.LINKED_TARGET).toList());
        }
        DigSessionStatus status = seedCollecting && !enoughSimilar ? DigSessionStatus.PREPARING
                : !cards.isEmpty() ? DigSessionStatus.READY
                : DigSessionStatus.EMPTY;
        return new DigSessionResponseDto(status, new ArtistRef(seed.getName(), seed.getItunesArtistId()), null, null,
                cards);
    }

    // 아티스트 시드의 두 구성이 함께 쓰는, 출처 하나로 묶이지 않는 후보. 국내 시드가 아니면 domestic은 빈 목록
    private record SeedPools(Iterable<Candidate> domestic, Iterable<Candidate> otherGenre,
            Iterable<Candidate> distant) {
    }

    // 비슷한 아티스트(역방향 포함)로 채우고, 10장이 안 되면 같은 레이블·유통사 → 시드를 높게 평가한 사람들의 평가 →
    // 같은 장르 순으로 채움. 앞의 둘은 시드와 장르가 맞는 곡만이고, 그래도 모자라면 장르가 다른 나머지 →
    // 시드만 꼽은 장르가 다른 아티스트 순
    private static void fillFirstSeedDeck(Deck deck, SeedPools pools, int size) {
        deck.fill(DOMESTIC_POOL, pools.domestic(), scaled(DOMESTIC_QUOTA, size));
        deck.fill(DigSource.SIMILAR_ARTIST, Integer.MAX_VALUE);
        // 10장을 채우면 대체 출처를 섞지 않아 연결이 넉넉한 아티스트의 첫 판은 비슷한 아티스트만
        if (enoughSimilar(deck, size)) {
            return;
        }
        deck.fill(DOMESTIC_POOL, pools.domestic(), Integer.MAX_VALUE);
        for (DigSource fallback : SEED_FALLBACKS) {
            deck.fill(fallback, Integer.MAX_VALUE);
        }
        deck.fill(OTHER_GENRE_POOL, pools.otherGenre(), Integer.MAX_VALUE);
        deck.fill(DISTANT_POOL, pools.distant(), Integer.MAX_VALUE);
    }

    // 비슷한 아티스트가 고정이라 같은 아티스트의 다른 곡만 되풀이되지 않도록, 아직 나오지 않은 아티스트를 관계가 가까운
    // 순서로 먼저 쓰고 다 쓰면 나온 지 오래된 아티스트로 돌아옴. 장르만 같은 곡은 그 뒤에 같은 방식으로(새 아티스트 →
    // 이미 나온 아티스트), 장르가 다른 곡은 그다음.
    // 담았거나 높게 평가한 아티스트는 앞에서 몫을 썼으므로 여기까지 채우고도 모자랄 때만, 거듭 넘긴 아티스트가 마지막
    private static void fillNextSeedDeck(Deck deck, SeedPools pools, int size) {
        deck.fill(DOMESTIC_POOL, pools.domestic(), scaled(DOMESTIC_QUOTA, size));
        for (DigSource source : SEED_RELATED) {
            deck.fill(source, Integer.MAX_VALUE);
        }
        deck.fillHeldBack(SEED_RELATED);
        deck.fill(DOMESTIC_POOL, pools.domestic(), Integer.MAX_VALUE);
        deck.fill(DigSource.GENRE_CATALOG, Integer.MAX_VALUE);
        deck.fillHeldBack(EnumSet.of(DigSource.GENRE_CATALOG));
        deck.fill(OTHER_GENRE_POOL, pools.otherGenre(), Integer.MAX_VALUE);
        deck.fill(DISTANT_POOL, pools.distant(), Integer.MAX_VALUE);
        deck.fillHeldBack(EnumSet.allOf(DigSource.class));
        deck.fillOverQuota();
        deck.fillResting();
    }

    // 비슷한 아티스트(한 다리 건넌 아티스트 포함)만으로 한 판이 되는지. 모자라면 수집이 끝나기를 기다릴 만함
    private static boolean enoughSimilar(Deck deck, int size) {
        return deck.count(DigSource.SIMILAR_ARTIST) + deck.count(DigSource.SIMILAR_OF_SIMILAR)
                >= Math.min(size, ArtistSimilarSyncService.LINKED_TARGET);
    }

    // 단계마다 앞 단계로 자리가 차지 않을 때만 조회
    private static Iterable<Candidate> inOrder(List<Supplier<List<Candidate>>> stages) {
        return () -> stages.stream().flatMap(stage -> stage.get().stream()).iterator();
    }

    // 검색으로 찾은 저장 전 곡은 아티스트도 처음 볼 수 있어, 아티스트 화면처럼 iTunes로 확인해 등록
    private Artist findOrRegisterSeed(Long itunesArtistId) {
        return artistRepository.findByItunesArtistId(itunesArtistId)
                .or(() -> artistResolver.registerById(itunesArtistId)
                        .flatMap(resolved -> artistRepository.findByItunesArtistId(resolved.itunesArtistId())))
                .orElseThrow(() -> new BusinessException(ErrorCode.NOT_FOUND, "해당 아티스트가 없습니다."));
    }

    // 고른 순서대로 미리듣기가 있는 곡을 size장까지 카드로. 앞쪽(몫)이 예비 카드보다 먼저 들어감
    private List<DigCardDto> deal(DigContext context, Deck deck, int size) {
        if (deck.picked.isEmpty()) {
            return List.of();
        }

        Map<Long, Song> songs = songRepository.findAllById(deck.picked.stream().map(pick -> pick.song().songId())
                        .toList()).stream()
                .collect(Collectors.toMap(Song::getId, Function.identity()));
        List<Song> ordered = deck.picked.stream().map(pick -> songs.get(pick.song().songId()))
                .filter(song -> song != null && song.isActive())
                .toList();
        SongPreviews previews = previewService.songPreviews(ordered);
        List<DigCardDto> cards = new ArrayList<>();
        for (Pick pick : deck.picked) {
            Song song = songs.get(pick.song().songId());
            PreviewTrackResponseDto preview = song == null || !song.isActive() ? null
                    : previews.byTrackId().get(song.getItunesTrackId());
            if (preview != null && cards.size() < size) {
                cards.add(new DigCardDto(DigSongDto.from(song), preview.previewUrl(), pick.source(), pick.reason()));
            }
        }
        if (cards.isEmpty() && previews.failed()) {
            throw new BusinessException(ErrorCode.EXTERNAL_API_UNAVAILABLE,
                    "미리듣기를 불러오지 못했습니다. 잠시 후 다시 시도해 주세요.");
        }
        // 소스 순서대로 몰리지 않도록 같은 날에는 같은 순서로 섞음
        Collections.shuffle(cards, context.random("deck"));
        return cards;
    }

    // 몫은 12장 기준이라 다른 장수에서는 비율대로
    private static int scaled(int quota, int size) {
        return (int) Math.round(quota * size / (double) DEFAULT_SIZE);
    }

    // 카드로 바꾸기 전 고른 곡 하나와 고를 당시의 출처·근거
    public record Pick(SongRef song, DigSource source, DigReasonDto reason) {
    }

    // 소스마다 먼저 쓰는 순서대로 나눈 후보 묶음. 조회는 처음 쓰일 때 한 번만이고, 앞 묶음에서 자리가 차면 뒤 묶음은 조회하지 않음
    private static final class Sources {

        private final Map<DigSource, List<Supplier<List<Candidate>>>> tiers = new EnumMap<>(DigSource.class);
        private final Map<DigSource, Integer> maxCards = new EnumMap<>(DigSource.class);

        private void put(DigSource source, Supplier<List<Candidate>> candidates) {
            put(source, List.of(candidates));
        }

        private void put(DigSource source, List<Supplier<List<Candidate>>> candidates) {
            tiers.put(source, candidates.stream().map(DigCandidateFinder::memoized).toList());
        }

        // 몫·보충·쉬는 아티스트까지 모두 더한 이 소스의 최대 장수. 정하지 않으면 제한 없음
        private void limit(DigSource source, int cards) {
            maxCards.put(source, cards);
        }

        private int maxCards(DigSource source) {
            return maxCards.getOrDefault(source, Integer.MAX_VALUE);
        }

        private Stream<Candidate> candidates(DigSource source) {
            return tiers.getOrDefault(source, List.of()).stream().flatMap(tier -> tier.get().stream());
        }

        // 시드가 없으면 묶음도 없음
        private List<Candidate> first(DigSource source) {
            return tiers.get(source).stream().findFirst().map(Supplier::get).orElse(List.of());
        }
    }

    // 고른 카드와 겹침 판정. 같은 곡·같은 곡의 다른 판본·이미 판단한 곡·이미 나온 아티스트는 건너뜀
    private static final class Deck {

        private final int target;
        private final Set<String> blockedKeys;
        private final Set<Long> restingArtistIds;
        private final Sources sources;
        private final Map<String, Iterator<Candidate>> cursors = new HashMap<>();
        private final Set<Long> songIds = new HashSet<>();
        private final Set<String> artists = new HashSet<>();
        private final List<Pick> picked = new ArrayList<>();
        private final List<Candidate> resting = new ArrayList<>();
        private final Map<Long, Integer> heldBackOrder = new HashMap<>();
        private final List<Candidate> heldBack = new ArrayList<>();
        private final Set<Long> limitedArtists = new HashSet<>();

        private Deck(int target, Set<String> judgedKeys, Set<Long> restingArtistIds, Sources sources) {
            this.target = target;
            this.blockedKeys = new HashSet<>(judgedKeys);
            this.restingArtistIds = restingArtistIds;
            this.sources = sources;
        }

        private int fill(DigSource source, int limit) {
            return fill(source.name(), () -> sources.candidates(source).iterator(), limit);
        }

        // 같은 이름으로 다시 채우면 남은 후보부터 이어 감. 채운 장수를 돌려줌
        private int fill(String name, Iterable<Candidate> pool, int limit) {
            if (limit <= 0) {
                return 0;
            }
            Iterator<Candidate> cursor = cursors.computeIfAbsent(name, key -> pool.iterator());
            int taken = 0;
            while (taken < limit && picked.size() < target && cursor.hasNext()) {
                Candidate candidate = cursor.next();
                if (isResting(candidate)) {
                    resting.add(candidate);
                } else if (heldBackOrder.containsKey(artistOf(candidate))) {
                    heldBack.add(candidate);
                } else if (take(candidate)) {
                    taken++;
                }
            }
            return taken;
        }

        // 이 아티스트(iTunes ID)의 후보는 이제부터 만나도 넣지 않고 미뤄 둠. 앞에 적힌 아티스트가 먼저 돌아옴
        private void holdBack(List<Long> itunesArtistIds) {
            itunesArtistIds.forEach(id -> heldBackOrder.putIfAbsent(id, heldBackOrder.size()));
        }

        // 미뤄 둔 아티스트 가운데 따로 정한 몫으로만 내는 아티스트. fillOverQuota를 부르기 전에는 돌아오지 않음
        private void limitToQuota(List<Long> itunesArtistIds) {
            limitedArtists.addAll(itunesArtistIds);
        }

        // 지금까지 만난 미뤄 둔 아티스트 가운데 이 소스들의 후보
        private void fillHeldBack(Collection<DigSource> from) {
            takeHeldBack(candidate -> from.contains(candidate.source())
                    && !limitedArtists.contains(artistOf(candidate)));
        }

        private void fillOverQuota() {
            takeHeldBack(candidate -> limitedArtists.contains(artistOf(candidate)));
        }

        // 여러 소스에서 겹쳐 모였어도 한 아티스트는 한 번만 들어감
        private void takeHeldBack(Predicate<Candidate> allowed) {
            heldBack.stream()
                    .filter(allowed)
                    .sorted(Comparator.comparing(candidate -> heldBackOrder.get(artistOf(candidate))))
                    .takeWhile(candidate -> picked.size() < target)
                    .forEach(this::take);
        }

        // 미뤄 둔 쉬는 아티스트를 만난 순서대로. 여러 소스에서 겹쳐 모였을 수 있어 겹침 판정은 그대로 거침.
        // 미리듣기가 있는 카드가 앞에서 다 차면 쓰이지 않도록 반드시 마지막에 호출
        private void fillResting() {
            for (Candidate candidate : resting) {
                if (picked.size() >= target) {
                    return;
                }
                take(candidate);
            }
        }

        // 후보 하나의 곡은 모두 같은 아티스트. iTunes 아티스트 ID가 없는 예전 곡은 쉬기 대상이 아님
        private boolean isResting(Candidate candidate) {
            return candidate.songs().stream()
                    .map(SongRef::itunesArtistId)
                    .anyMatch(artistId -> artistId != null && restingArtistIds.contains(artistId));
        }

        private long count(DigSource source) {
            return picked.stream().filter(pick -> pick.source() == source).count();
        }

        private boolean take(Candidate candidate) {
            if (count(candidate.source()) >= sources.maxCards(candidate.source())) {
                return false;
            }
            for (SongRef song : candidate.songs()) {
                String key = DigCandidateFinder.editionKey(song);
                String artist = artistKey(song);
                if (songIds.contains(song.songId()) || blockedKeys.contains(key) || artists.contains(artist)) {
                    continue;
                }
                songIds.add(song.songId());
                blockedKeys.add(key);
                artists.add(artist);
                picked.add(new Pick(song, candidate.source(), candidate.reason()));
                return true;
            }
            return false;
        }

        private static Long artistOf(Candidate candidate) {
            return candidate.songs().isEmpty() ? null : candidate.songs().get(0).itunesArtistId();
        }

        // iTunes 아티스트 ID가 없는 예전 곡은 정규화한 아티스트 이름으로
        private static String artistKey(SongRef song) {
            return song.itunesArtistId() != null ? "id:" + song.itunesArtistId()
                    : "name:" + SongDuplicates.artistKey(song.artist());
        }
    }
}
