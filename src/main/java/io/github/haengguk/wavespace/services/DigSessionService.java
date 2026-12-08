package io.github.haengguk.wavespace.services;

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
import io.github.haengguk.wavespace.models.ArtistImageStatus;
import io.github.haengguk.wavespace.models.DigSessionStatus;
import io.github.haengguk.wavespace.models.DigSource;
import io.github.haengguk.wavespace.models.Song;
import io.github.haengguk.wavespace.repositories.ArtistRepository;
import io.github.haengguk.wavespace.repositories.DigCandidateRepository.SongRef;
import io.github.haengguk.wavespace.repositories.SongRepository;
import io.github.haengguk.wavespace.services.DigCandidateFinder.Candidate;
import io.github.haengguk.wavespace.services.DigCandidateFinder.DigContext;
import io.github.haengguk.wavespace.services.DigCandidateFinder.Seed;
import io.github.haengguk.wavespace.services.DigCandidateFinder.SeedArtistCandidates;
import io.github.haengguk.wavespace.services.PreviewService.SongPreviews;
import io.github.haengguk.wavespace.services.catalog.ArtistDigTrackOnDemandService;
import io.github.haengguk.wavespace.services.catalog.ArtistSimilarSyncService;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Propagation;
import org.springframework.transaction.annotation.Transactional;

import java.time.Clock;
import java.time.LocalDateTime;
import java.util.ArrayList;
import java.util.Collections;
import java.util.EnumMap;
import java.util.HashSet;
import java.util.Iterator;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.function.Function;
import java.util.function.Supplier;
import java.util.stream.Collectors;

// 디깅 세션 조립. 소스별 몫을 먼저 채우고, 모자라면 구성 순서대로 여유 있는 소스가, 그래도 모자라면 폴백이 채움.
// 미리듣기가 없는 곡을 갈음할 예비 카드까지 고른 뒤 미리듣기 주소를 한 번에 확인
@Service
public class DigSessionService {

    public static final int DEFAULT_SIZE = 12;
    public static final int MAX_SIZE = 20;
    // 미리듣기가 없는 곡을 갈음할 여분
    private static final int SPARE_CARDS = 6;

    private record Slot(DigSource source, int quota) {
    }

    // 내 취향 구성(12장 기준 몫). 장르 인기곡·공연 아티스트 소스는 직접 고르기 단계에서 추가
    private static final List<Slot> TASTE_SLOTS = List.of(
            new Slot(DigSource.SIMILAR_ARTIST, 5),
            new Slot(DigSource.FRIEND_RATING, 2),
            new Slot(DigSource.LIST_NEIGHBOR, 1),
            new Slot(DigSource.KNOWN_ARTIST, 2));
    private static final List<DigSource> TASTE_FALLBACKS = List.of(DigSource.GENRE_CHART, DigSource.CHART);

    private final DigCandidateFinder finder;
    private final SongRepository songRepository;
    private final ArtistRepository artistRepository;
    private final PreviewService previewService;
    private final ArtistDigTrackOnDemandService digTrackOnDemand;
    private final ArtistSimilarSyncService similarSync;
    private final DigSessionProperties properties;
    private final Clock clock;

    public DigSessionService(DigCandidateFinder finder, SongRepository songRepository,
            ArtistRepository artistRepository, PreviewService previewService,
            ArtistDigTrackOnDemandService digTrackOnDemand, ArtistSimilarSyncService similarSync,
            DigSessionProperties properties, Clock clock) {
        this.finder = finder;
        this.songRepository = songRepository;
        this.artistRepository = artistRepository;
        this.previewService = previewService;
        this.digTrackOnDemand = digTrackOnDemand;
        this.similarSync = similarSync;
        this.properties = properties;
        this.clock = clock;
    }

    // 미리듣기 확인에 외부 호출이 있어 트랜잭션 없이 조회만. 판단 기록은 남기지 않음
    @Transactional(propagation = Propagation.NOT_SUPPORTED)
    public DigSessionResponseDto getTasteSession(Long userId, int size) {
        DigContext context = new DigContext(userId, LocalDateTime.now(clock));
        List<Seed> seeds = finder.seeds(context);
        Map<DigSource, Supplier<List<Candidate>>> sources = new EnumMap<>(DigSource.class);
        sources.put(DigSource.SIMILAR_ARTIST,
                () -> finder.similarArtists(context, seeds, properties.featuredRatioUnknown()));
        sources.put(DigSource.FRIEND_RATING, () -> finder.friendRatings(context));
        sources.put(DigSource.LIST_NEIGHBOR, () -> finder.listNeighbors(context));
        sources.put(DigSource.KNOWN_ARTIST,
                () -> finder.knownArtists(context, seeds, properties.featuredRatioKnown()));
        sources.put(DigSource.GENRE_CHART, () -> finder.preferredGenreCharts(context));
        sources.put(DigSource.CHART, () -> finder.charts(context));

        List<DigCardDto> cards = cards(context, size, TASTE_SLOTS, TASTE_FALLBACKS, sources);
        return new DigSessionResponseDto(cards.isEmpty() ? DigSessionStatus.EMPTY : DigSessionStatus.READY, null,
                null, null, cards);
    }

    // 아티스트 화면에서 시작한 세션. 비슷한 아티스트·대표곡을 아직 모으는 중이면 즉시 수집에 넣고,
    // 모인 곡이 하나도 없을 때만 PREPARING
    @Transactional(propagation = Propagation.NOT_SUPPORTED)
    public DigSessionResponseDto getSeedSession(Long userId, Long seedItunesArtistId, int size) {
        Artist seed = artistRepository.findByItunesArtistId(seedItunesArtistId)
                .orElseThrow(() -> new BusinessException(ErrorCode.NOT_FOUND, "해당 아티스트가 없습니다."));
        DigContext context = new DigContext(userId, LocalDateTime.now(clock));
        SeedArtistCandidates found = finder.seedArtist(context, seed, properties.featuredRatioUnknown());
        List<DigCardDto> cards = cards(context, size, List.of(new Slot(DigSource.SIMILAR_ARTIST, DEFAULT_SIZE)), List.of(),
                Map.of(DigSource.SIMILAR_ARTIST, found::candidates));

        boolean collecting = found.pending()
                || (seed.getSimilarStatus() == ArtistImageStatus.PENDING && similarSync.canCollect());
        if (collecting) {
            digTrackOnDemand.request(seed.getItunesArtistId(), seed.getName());
        }
        DigSessionStatus status = !cards.isEmpty() ? DigSessionStatus.READY
                : collecting ? DigSessionStatus.PREPARING
                : DigSessionStatus.EMPTY;
        return new DigSessionResponseDto(status, new ArtistRef(seed.getName(), seed.getItunesArtistId()), null, null,
                cards);
    }

    private List<DigCardDto> cards(DigContext context, int size, List<Slot> slots, List<DigSource> fallbacks,
            Map<DigSource, Supplier<List<Candidate>>> sources) {
        Deck deck = new Deck(size + SPARE_CARDS, finder.judgedKeys(context), sources);
        for (Slot slot : slots) {
            deck.fill(slot.source(), scaled(slot.quota(), size));
        }
        for (Slot slot : slots) {
            deck.fill(slot.source(), Integer.MAX_VALUE);
        }
        for (DigSource fallback : fallbacks) {
            deck.fill(fallback, Integer.MAX_VALUE);
        }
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

    private record Pick(SongRef song, DigSource source, DigReasonDto reason) {
    }

    // 고른 카드와 겹침 판정. 같은 곡·같은 곡의 다른 판본·이미 판단한 곡·이미 나온 아티스트는 건너뜀
    private static final class Deck {

        private final int target;
        private final Set<String> blockedKeys;
        private final Map<DigSource, Supplier<List<Candidate>>> sources;
        private final Map<DigSource, Iterator<Candidate>> cursors = new EnumMap<>(DigSource.class);
        private final Set<Long> songIds = new HashSet<>();
        private final Set<String> artists = new HashSet<>();
        private final List<Pick> picked = new ArrayList<>();

        private Deck(int target, Set<String> judgedKeys, Map<DigSource, Supplier<List<Candidate>>> sources) {
            this.target = target;
            this.blockedKeys = new HashSet<>(judgedKeys);
            this.sources = sources;
        }

        // 소스 목록은 처음 필요할 때 한 번만 조회
        private void fill(DigSource source, int limit) {
            Iterator<Candidate> cursor = cursors.computeIfAbsent(source,
                    key -> sources.getOrDefault(key, List::of).get().iterator());
            int taken = 0;
            while (taken < limit && picked.size() < target && cursor.hasNext()) {
                if (take(cursor.next())) {
                    taken++;
                }
            }
        }

        private boolean take(Candidate candidate) {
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

        // iTunes 아티스트 ID가 없는 예전 곡은 정규화한 아티스트 이름으로
        private static String artistKey(SongRef song) {
            return song.itunesArtistId() != null ? "id:" + song.itunesArtistId()
                    : "name:" + SongDuplicates.artistKey(song.artist());
        }
    }
}
