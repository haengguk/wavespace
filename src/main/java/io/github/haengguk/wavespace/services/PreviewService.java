package io.github.haengguk.wavespace.services;

import io.github.haengguk.wavespace.config.CacheConfig;
import io.github.haengguk.wavespace.dto.ItunesAlbumLookup;
import io.github.haengguk.wavespace.dto.ItunesResponseDto.ItunesResultDto;
import io.github.haengguk.wavespace.dto.PreviewTrackResponseDto;
import io.github.haengguk.wavespace.dto.SongResponseDto;
import io.github.haengguk.wavespace.exceptions.BusinessException;
import io.github.haengguk.wavespace.exceptions.ErrorCode;
import io.github.haengguk.wavespace.models.Song;
import io.github.haengguk.wavespace.repositories.SongRepository;
import lombok.extern.slf4j.Slf4j;
import org.springframework.cache.Cache;
import org.springframework.cache.CacheManager;
import org.springframework.cache.annotation.Cacheable;
import org.springframework.stereotype.Service;

import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.Objects;
import java.util.Optional;
import java.util.Set;
import java.util.stream.Collectors;

// 리뷰 카드의 미리듣기 버튼이 누를 때 부르는 대표 곡 조회. 목록 응답마다 iTunes를 부르면 호출 제한에 걸려 버튼 단위로 분리
@Slf4j
@Service
public class PreviewService {

    private static final String KR_STORE = "KR";
    // 목록 한 번의 곡 수. 기본 스토어 조회 한 번에 다 담기도록 iTunes 묶음 크기와 같게 둠
    private static final int MAX_LIST_TRACKS = ItunesClient.LOOKUP_BATCH_SIZE;

    // 여러 곡을 한 번에 확인하는 디깅 세션 결과. failed면 iTunes 조회가 실패해 캐시에 있던 곡만 담김
    public record SongPreviews(Map<Long, PreviewTrackResponseDto> byTrackId, boolean failed) {
    }

    private final MusicSearchService musicSearchService;
    private final ItunesClient itunesClient;
    private final SongService songService;
    private final SongRepository songRepository;
    private final CacheManager cacheManager;

    public PreviewService(MusicSearchService musicSearchService, ItunesClient itunesClient, SongService songService,
            SongRepository songRepository, CacheManager cacheManager) {
        this.musicSearchService = musicSearchService;
        this.itunesClient = itunesClient;
        this.songService = songService;
        this.songRepository = songRepository;
        this.cacheManager = cacheManager;
    }

    @Cacheable(cacheNames = CacheConfig.ITUNES_PREVIEW, key = "'SONG:' + #itunesTrackId", unless = "#result == null")
    public Optional<PreviewTrackResponseDto> songPreview(Long itunesTrackId) {
        return trackPreview(itunesTrackId);
    }

    // 수록곡 순서대로 보고 미리듣기가 있는 첫 곡
    @Cacheable(cacheNames = CacheConfig.ITUNES_PREVIEW, key = "'ALBUM:' + #itunesCollectionId", unless = "#result == null")
    public Optional<PreviewTrackResponseDto> albumPreview(Long itunesCollectionId) {
        return musicSearchService.lookupAlbum(itunesCollectionId)
                .map(ItunesAlbumLookup::tracks)
                .flatMap(PreviewService::firstPlayable);
    }

    // 아티스트 화면 인기 곡 1위를 먼저 쓰고, 리뷰된 곡이 없거나 미리듣기가 없으면 iTunes 아티스트 검색의 첫 곡
    @Cacheable(cacheNames = CacheConfig.ITUNES_PREVIEW,
            key = "'ARTIST:' + #artistName.trim().toLowerCase() + '|' + #itunesArtistId", unless = "#result == null")
    public Optional<PreviewTrackResponseDto> artistPreview(String artistName, Long itunesArtistId) {
        Optional<PreviewTrackResponseDto> topTrack = songService.getTopTracksByArtist(artistName).stream()
                .filter(song -> sameArtist(song, artistName, itunesArtistId))
                .map(SongResponseDto::getItunesTrackId)
                .filter(Objects::nonNull)
                .findFirst()
                .flatMap(this::trackPreview);
        if (topTrack.isPresent()) {
            return topTrack;
        }
        List<ItunesResultDto> searched = itunesClient.search(artistName, "artist").stream()
                .filter(track -> itunesArtistId != null
                        ? itunesArtistId.equals(track.getArtistId())
                        : artistName.trim().equalsIgnoreCase(track.getArtistName()))
                .toList();
        return firstPlayable(searched);
    }

    // 저장된 곡만 조회. 공개 API라 모르는 곡 번호로 iTunes를 대신 부르지 않게 함
    public List<PreviewTrackResponseDto> previewsOf(List<Long> itunesTrackIds) {
        List<Long> ids = itunesTrackIds.stream().filter(Objects::nonNull).distinct().toList();
        if (ids.size() > MAX_LIST_TRACKS) {
            throw new BusinessException(ErrorCode.BAD_REQUEST, "한 번에 " + MAX_LIST_TRACKS + "곡까지 조회할 수 있습니다.");
        }
        Map<Long, PreviewTrackResponseDto> previews = songPreviews(songRepository.findByItunesTrackIdIn(ids)).byTrackId();
        return ids.stream().map(previews::get).filter(Objects::nonNull).toList();
    }

    // songPreview와 같은 캐시 칸('SONG:' + 곡 ID)에 응답 DTO 그대로 읽고 씀. @Cacheable이 Optional을 풀어 저장하므로
    // Optional은 넣지 않고, 미리듣기가 없는 곡도 기존처럼 캐시하지 않음.
    // 캐시에 없는 곡은 기본 스토어 묶음과 KR 전용 곡 묶음으로 iTunes를 최대 두 번 부름
    public SongPreviews songPreviews(List<Song> songs) {
        Cache cache = cacheManager.getCache(CacheConfig.ITUNES_PREVIEW);
        Map<Long, PreviewTrackResponseDto> found = new HashMap<>();
        List<Song> missing = new ArrayList<>();
        for (Song song : songs) {
            PreviewTrackResponseDto cached = cache == null ? null
                    : cache.get(songPreviewKey(song.getItunesTrackId()), PreviewTrackResponseDto.class);
            if (cached != null) {
                found.put(song.getItunesTrackId(), cached);
            } else {
                missing.add(song);
            }
        }
        List<Long> defaultStore = trackIds(missing, false);
        List<Long> krStore = trackIds(missing, true);
        boolean failed = false;
        try {
            lookUpPreviews(defaultStore, null, cache, found);
            lookUpPreviews(krStore, KR_STORE, cache, found);
        } catch (RuntimeException e) {
            // 예외 메시지에 요청 주소가 담길 수 있어 종류만 기록
            log.warn("미리듣기 일괄 조회 실패, 캐시에 있는 곡만 사용: {}", e.getClass().getSimpleName());
            failed = true;
        }
        return new SongPreviews(found, failed);
    }

    private void lookUpPreviews(List<Long> trackIds, String country, Cache cache,
            Map<Long, PreviewTrackResponseDto> found) {
        for (int from = 0; from < trackIds.size(); from += ItunesClient.LOOKUP_BATCH_SIZE) {
            List<Long> batch = trackIds.subList(from, Math.min(from + ItunesClient.LOOKUP_BATCH_SIZE, trackIds.size()));
            Set<Long> requested = Set.copyOf(batch);
            for (ItunesResultDto track : itunesClient.lookupMany(batch, country)) {
                if (track.getTrackId() == null || !requested.contains(track.getTrackId())
                        || !SearchResultDuplicates.isSong(track) || !hasText(track.getPreviewUrl())) {
                    continue;
                }
                PreviewTrackResponseDto preview = PreviewTrackResponseDto.from(track);
                found.put(track.getTrackId(), preview);
                if (cache != null) {
                    cache.put(songPreviewKey(track.getTrackId()), preview);
                }
            }
        }
    }

    // storeCountry가 KR인 곡만 KR 스토어에서 찾음. 나머지는 기본 스토어
    private static List<Long> trackIds(List<Song> songs, boolean krOnly) {
        return songs.stream()
                .filter(song -> KR_STORE.equals(song.getStoreCountry()) == krOnly)
                .map(Song::getItunesTrackId)
                .filter(Objects::nonNull)
                .distinct()
                .collect(Collectors.toList());
    }

    private static String songPreviewKey(Long itunesTrackId) {
        return "SONG:" + itunesTrackId;
    }

    private Optional<PreviewTrackResponseDto> trackPreview(Long itunesTrackId) {
        return musicSearchService.lookupTrack(itunesTrackId)
                .filter(track -> hasText(track.getPreviewUrl()))
                .map(PreviewTrackResponseDto::from);
    }

    // 인기 곡 목록은 이름 부분 일치라 다른 아티스트가 섞일 수 있어 ID, 없으면 이름 완전 일치로 거름
    private static boolean sameArtist(SongResponseDto song, String artistName, Long itunesArtistId) {
        if (itunesArtistId != null && song.getItunesArtistId() != null) {
            return itunesArtistId.equals(song.getItunesArtistId());
        }
        return artistName.trim().equalsIgnoreCase(song.getArtist());
    }

    // 뮤직비디오 미리듣기는 영상이라 곡 항목만
    private static Optional<PreviewTrackResponseDto> firstPlayable(List<ItunesResultDto> tracks) {
        return tracks.stream()
                .filter(SearchResultDuplicates::isSong)
                .filter(track -> hasText(track.getPreviewUrl()))
                .findFirst()
                .map(PreviewTrackResponseDto::from);
    }

    private static boolean hasText(String value) {
        return value != null && !value.isBlank();
    }
}
