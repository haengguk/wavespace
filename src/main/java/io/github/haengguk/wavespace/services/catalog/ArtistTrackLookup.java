package io.github.haengguk.wavespace.services.catalog;

import io.github.haengguk.wavespace.config.CatalogConfig;
import io.github.haengguk.wavespace.dto.ItunesResponseDto.ItunesResultDto;
import io.github.haengguk.wavespace.services.ItunesClient;
import io.github.haengguk.wavespace.services.SearchResultDuplicates;
import org.springframework.beans.factory.annotation.Qualifier;
import org.springframework.stereotype.Component;

import java.util.HashMap;
import java.util.HashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;

// 아티스트 최대 10명의 대표곡을 한 번에 조회. 디깅 대표곡 수집과 곡 풀 확장이 같은 규칙을 쓰도록 분리
@Component
public class ArtistTrackLookup {

    // KR 스토어 응답은 인기순이 아니라 리믹스가 앞에 옴. 기본 스토어에 곡이 없는 아티스트만 보완
    private static final String FALLBACK_STORE = "KR";
    private static final String ARTIST_WRAPPER = "artist";
    private static final String TRACK_WRAPPER = "track";

    // songs는 응답 순서대로 뮤직비디오·미리듣기 없는 곡을 빼고, 수록 음반만 다른 같은 곡을 하나로 묶은 목록
    public record Found(ItunesResultDto artist, List<ItunesResultDto> songs) {
    }

    // missing은 기본 스토어와 KR 응답에 아티스트 항목이 모두 없는 ID.
    // 어느 쪽에도 없는 ID는 KR을 조회하기 전에 멈춰 아직 모르는 것
    public record TopTracks(Map<Long, Found> found, Set<Long> missing) {
    }

    private final ItunesClient itunesClient;
    private final ThrottledCaller itunesCaller;

    public ArtistTrackLookup(ItunesClient itunesClient,
            @Qualifier(CatalogConfig.ITUNES_BATCH_CALLER) ThrottledCaller itunesCaller) {
        this.itunesClient = itunesClient;
        this.itunesCaller = itunesCaller;
    }

    TopTracks topTracks(List<Long> itunesArtistIds, ItunesPace pace) {
        Map<Long, Found> found = new HashMap<>();
        Set<Long> missing = new HashSet<>();
        if (!pace.mayCall().getAsBoolean()) {
            return new TopTracks(found, missing);
        }
        Map<Long, Found> primary = lookup(itunesArtistIds, null, pace);
        primary.forEach((id, artist) -> {
            if (!artist.songs().isEmpty()) {
                found.put(id, artist);
            }
        });
        List<Long> rest = itunesArtistIds.stream().filter(id -> !found.containsKey(id)).toList();
        if (rest.isEmpty() || !pace.mayCall().getAsBoolean()) {
            return new TopTracks(found, missing);
        }
        Map<Long, Found> fallback = lookup(rest, FALLBACK_STORE, pace);
        for (Long id : rest) {
            Found known = primary.get(id);
            Found korean = fallback.get(id);
            if (known == null && korean == null) {
                missing.add(id);
            } else {
                found.put(id, new Found(known != null ? known.artist() : korean.artist(),
                        korean != null ? korean.songs() : List.of()));
            }
        }
        return new TopTracks(found, missing);
    }

    private Map<Long, Found> lookup(List<Long> ids, String store, ItunesPace pace) {
        return read(itunesCaller.call(() -> itunesClient.lookupArtistTopTracks(ids, store), pace.interval()), ids);
    }

    // 여러 명을 함께 조회하면 일부가 통째로 빠지기도 함. 함께 조회한 다른 아티스트의 협업곡에 ID가 섞여 올 수 있어
    // 곡이 아니라 아티스트 항목으로 응답에 있는지 판단
    private static Map<Long, Found> read(List<ItunesResultDto> results, List<Long> ids) {
        Map<Long, Found> artists = new HashMap<>();
        for (ItunesResultDto entry : results) {
            Long id = entry.getArtistId();
            if (!ARTIST_WRAPPER.equals(entry.getWrapperType()) || id == null || !ids.contains(id)) {
                continue;
            }
            artists.putIfAbsent(id, new Found(entry, SearchResultDuplicates.representatives(results.stream()
                    .filter(result -> TRACK_WRAPPER.equals(result.getWrapperType()))
                    .filter(result -> id.equals(result.getArtistId()))
                    .filter(result -> result.getTrackId() != null && result.getPreviewUrl() != null)
                    .toList())));
        }
        return artists;
    }
}
