package io.github.haengguk.wavespace.services.catalog;

import io.github.haengguk.wavespace.config.CatalogConfig;
import io.github.haengguk.wavespace.config.DigPoolProperties;
import io.github.haengguk.wavespace.dto.ItunesResponseDto.ItunesResultDto;
import io.github.haengguk.wavespace.models.PreferredGenre;
import io.github.haengguk.wavespace.models.Song;
import io.github.haengguk.wavespace.repositories.SongRepository;
import io.github.haengguk.wavespace.services.ItunesClient;
import io.github.haengguk.wavespace.services.SearchResultDuplicates;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.annotation.Qualifier;
import org.springframework.dao.DataAccessException;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Propagation;
import org.springframework.transaction.annotation.Transactional;

import java.time.LocalDateTime;
import java.util.ArrayList;
import java.util.Collections;
import java.util.EnumMap;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.stream.Collectors;

// 디깅 GENRE_TOP 후보용 장르별 인기곡(최대 100곡) 수집. 새벽 디깅 수집 작업의 마지막 단계.
// 피드 조회나 iTunes 조회가 실패하면 남은 장르를 다음 실행으로 넘기고, 이미 저장된 목록은 그대로 둠
@Slf4j
@Service
public class GenreTopSyncService {

    private static final String TRACK_WRAPPER = "track";

    // Apple 장르 목록(ws/genres?id=34)의 미국 스토어 장르 ID. 여러 개면 순위를 번갈아 섞음.
    // 한국 하위 장르는 미국 스토어에만 피드가 있어 함께 묶고, 발라드는 대응 장르가 없어 비움
    static final Map<PreferredGenre, List<Integer>> FEED_GENRES = feedGenres();

    public record SyncResult(int genresChecked, int genresUpdated, int tracks, boolean interrupted) {

        static final SyncResult DISABLED = new SyncResult(0, 0, 0, false);
    }

    private final AppleGenreFeedClient feedClient;
    private final ItunesClient itunesClient;
    private final ThrottledCaller itunesCaller;
    private final SongRepository songRepository;
    private final GenreTopTrackWriter writer;
    private final DigPoolProperties properties;

    public GenreTopSyncService(AppleGenreFeedClient feedClient, ItunesClient itunesClient,
            @Qualifier(CatalogConfig.ITUNES_BATCH_CALLER) ThrottledCaller itunesCaller,
            SongRepository songRepository, GenreTopTrackWriter writer, DigPoolProperties properties) {
        this.feedClient = feedClient;
        this.itunesClient = itunesClient;
        this.itunesCaller = itunesCaller;
        this.songRepository = songRepository;
        this.writer = writer;
        this.properties = properties;
    }

    @Transactional(propagation = Propagation.NEVER)
    public SyncResult sync() {
        if (!properties.genreTopEnabled()) {
            return SyncResult.DISABLED;
        }
        int checked = 0;
        int updated = 0;
        int tracks = 0;
        boolean interrupted = false;
        for (Map.Entry<PreferredGenre, List<Integer>> genre : FEED_GENRES.entrySet()) {
            List<Long> trackIds;
            List<Song> newSongs;
            try {
                List<List<Long>> feeds = new ArrayList<>();
                for (int genreId : genre.getValue()) {
                    feeds.add(itunesCaller.call(() -> feedClient.fetchTopSongIds(genreId)));
                }
                trackIds = interleave(feeds, AppleGenreFeedClient.MAX_LIMIT);
                newSongs = newSongs(trackIds);
            } catch (RuntimeException e) {
                // 예외 메시지에 요청 주소가 담길 수 있어 종류만 기록
                log.warn("장르 인기곡 조회 실패, 남은 장르는 다음 실행에서 받습니다: {}", e.getClass().getSimpleName());
                interrupted = true;
                break;
            }
            checked++;
            if (trackIds.isEmpty()) {
                // 피드가 빈 목록이면 장르가 없어졌거나 일시 장애. 기존 목록 유지
                log.warn("장르 인기곡 피드가 비어 있어 기존 목록을 유지합니다: {}", genre.getKey());
                continue;
            }
            try {
                int saved = writer.replace(genre.getKey(), trackIds, newSongs, LocalDateTime.now());
                if (saved > 0) {
                    updated++;
                    tracks += saved;
                }
            } catch (DataAccessException e) {
                // 한 장르의 저장 실패로 나머지를 버리지 않음
                log.warn("장르 인기곡 저장 실패, 다음 장르로 넘어갑니다: {}", e.getClass().getSimpleName());
            }
        }
        log.info("장르 인기곡 수집 완료: {}개 장르 확인, {}개 장르 {}곡 저장", checked, updated, tracks);
        return new SyncResult(checked, updated, tracks, interrupted);
    }

    // DB에 없는 곡만 기본(미국) 스토어로 50곡씩 조회. 뮤직비디오와 미리듣기 없는 곡은 넣지 않음
    private List<Song> newSongs(List<Long> trackIds) {
        Set<Long> known = songRepository.findByItunesTrackIdIn(trackIds).stream()
                .map(Song::getItunesTrackId)
                .collect(Collectors.toSet());
        List<Long> missing = trackIds.stream().filter(id -> !known.contains(id)).toList();
        List<Song> songs = new ArrayList<>();
        for (int from = 0; from < missing.size(); from += ItunesClient.LOOKUP_BATCH_SIZE) {
            List<Long> batch = missing.subList(from, Math.min(from + ItunesClient.LOOKUP_BATCH_SIZE, missing.size()));
            Set<Long> wanted = Set.copyOf(batch);
            itunesCaller.call(() -> itunesClient.lookupMany(batch, null)).stream()
                    .filter(result -> TRACK_WRAPPER.equals(result.getWrapperType()))
                    .filter(SearchResultDuplicates::isSong)
                    .filter(result -> result.getTrackId() != null && wanted.contains(result.getTrackId()))
                    .filter(result -> result.getPreviewUrl() != null)
                    .map(ItunesResultDto::toSong)
                    .forEach(songs::add);
        }
        return songs;
    }

    // 피드마다 1위, 2위… 순서로 번갈아 담고 겹치는 곡은 앞의 것만 남김
    static List<Long> interleave(List<List<Long>> feeds, int limit) {
        Set<Long> merged = new LinkedHashSet<>();
        int longest = feeds.stream().mapToInt(List::size).max().orElse(0);
        for (int rank = 0; rank < longest && merged.size() < limit; rank++) {
            for (List<Long> feed : feeds) {
                if (rank < feed.size() && merged.size() < limit) {
                    merged.add(feed.get(rank));
                }
            }
        }
        return List.copyOf(merged);
    }

    private static Map<PreferredGenre, List<Integer>> feedGenres() {
        Map<PreferredGenre, List<Integer>> genres = new EnumMap<>(PreferredGenre.class);
        genres.put(PreferredGenre.KPOP, List.of(51));
        genres.put(PreferredGenre.JPOP, List.of(27));
        genres.put(PreferredGenre.POP, List.of(14));
        // 18만으로는 20곡 남짓이라 하위 장르 Hip-Hop(1073)과 Korean Hip-Hop(1242)을 더함
        genres.put(PreferredGenre.HIPHOP, List.of(18, 1073, 1242));
        genres.put(PreferredGenre.RNB, List.of(15));
        genres.put(PreferredGenre.ROCK, List.of(21, 1249));
        genres.put(PreferredGenre.ALTERNATIVE, List.of(20, 1231));
        genres.put(PreferredGenre.ELECTRONIC, List.of(7, 17));
        genres.put(PreferredGenre.JAZZ, List.of(11));
        genres.put(PreferredGenre.CLASSICAL, List.of(5));
        genres.put(PreferredGenre.SOUNDTRACK, List.of(16));
        // Country(6)는 미국 주류 컨트리 위주라 포크/어쿠스틱 목록에서 뺌
        genres.put(PreferredGenre.FOLK, List.of(10, 1289, 1252));
        return Collections.unmodifiableMap(genres);
    }
}
