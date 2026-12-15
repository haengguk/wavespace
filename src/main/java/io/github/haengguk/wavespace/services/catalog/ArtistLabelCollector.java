package io.github.haengguk.wavespace.services.catalog;

import io.github.haengguk.wavespace.config.CatalogConfig;
import io.github.haengguk.wavespace.dto.ItunesResponseDto.ItunesResultDto;
import io.github.haengguk.wavespace.models.Artist;
import io.github.haengguk.wavespace.services.ItunesClient;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.annotation.Qualifier;
import org.springframework.dao.DataAccessException;
import org.springframework.stereotype.Component;

import java.time.LocalDateTime;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.HashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;

// 최근 앨범의 저작권 표기에서 레이블·유통사를 읽어 저장. 디깅 대표곡 수집과 곡 풀 확장이 함께 씀
@Slf4j
@Component
public class ArtistLabelCollector {

    private static final String FALLBACK_STORE = "KR";
    private static final String COLLECTION_WRAPPER = "collection";

    private final ItunesClient itunesClient;
    private final ThrottledCaller itunesCaller;
    private final ArtistDigTrackWriter writer;

    public ArtistLabelCollector(ItunesClient itunesClient,
            @Qualifier(CatalogConfig.ITUNES_BATCH_CALLER) ThrottledCaller itunesCaller, ArtistDigTrackWriter writer) {
        this.itunesClient = itunesClient;
        this.itunesCaller = itunesCaller;
        this.writer = writer;
    }

    // 한 번에 최대 10명. 기본 스토어에 앨범이 없는 아티스트만 KR 스토어로 보완하고, 앨범이 하나도 없어도 확인 시각은 남김.
    // KR을 조회하기 전에 멈추면 남은 아티스트는 확인하지 않은 채로 둠. 반환값은 확인한 아티스트 수
    int collect(List<Artist> artists, ItunesPace pace) {
        if (artists.isEmpty() || !pace.mayCall().getAsBoolean()) {
            return 0;
        }
        List<Long> ids = artists.stream().map(Artist::getItunesArtistId).toList();
        Map<Long, List<String>> copyrights = lookup(ids, null, pace);
        Set<Long> checked = new HashSet<>(copyrights.keySet());
        List<Long> missing = ids.stream().filter(id -> !copyrights.containsKey(id)).toList();
        if (!missing.isEmpty() && pace.mayCall().getAsBoolean()) {
            copyrights.putAll(lookup(missing, FALLBACK_STORE, pace));
            checked.addAll(missing);
        }
        LocalDateTime checkedAt = LocalDateTime.now();
        int saved = 0;
        for (Artist artist : artists) {
            if (!checked.contains(artist.getItunesArtistId())) {
                continue;
            }
            try {
                writer.replaceLabels(artist.getId(), ArtistLabelParser.parseAll(
                        copyrights.getOrDefault(artist.getItunesArtistId(), List.of()), artist.getName()), checkedAt);
                saved++;
            } catch (DataAccessException e) {
                log.warn("디깅 레이블 저장 실패, 다음 아티스트로 넘어갑니다: {}", e.getClass().getSimpleName());
            }
        }
        return saved;
    }

    // 아티스트마다 저작권 표기가 있는 앨범 결과. 앨범이 하나도 없는 아티스트는 빠짐
    private Map<Long, List<String>> lookup(List<Long> ids, String store, ItunesPace pace) {
        Map<Long, List<String>> byArtist = new HashMap<>();
        for (ItunesResultDto result : itunesCaller.call(() -> itunesClient.lookupRecentAlbums(ids, store),
                pace.interval())) {
            if (COLLECTION_WRAPPER.equals(result.getWrapperType()) && ids.contains(result.getArtistId())) {
                List<String> copyrights = byArtist.computeIfAbsent(result.getArtistId(), id -> new ArrayList<>());
                if (result.getCopyright() != null && !result.getCopyright().isBlank()) {
                    copyrights.add(result.getCopyright());
                }
            }
        }
        return byArtist;
    }
}
