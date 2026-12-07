package io.github.haengguk.wavespace.services.catalog;

import io.github.haengguk.wavespace.config.CatalogConfig;
import io.github.haengguk.wavespace.config.ReleaseSyncProperties;
import io.github.haengguk.wavespace.dto.ItunesResponseDto.ItunesResultDto;
import io.github.haengguk.wavespace.models.Album;
import io.github.haengguk.wavespace.repositories.AlbumRepository;
import io.github.haengguk.wavespace.services.ItunesClient;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.annotation.Qualifier;
import org.springframework.data.domain.PageRequest;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Propagation;
import org.springframework.transaction.annotation.Transactional;

import java.time.LocalDateTime;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.concurrent.atomic.AtomicBoolean;

// 발매 연도만 아는 기존 앨범의 발매일·형태를 iTunes lookup으로 보충. 다 채워지면 호출 없음.
// 외부 호출은 트랜잭션 밖, 저장은 AlbumReleaseWriter의 짧은 트랜잭션
@Slf4j
@Service
public class AlbumReleaseBackfillService {

    public record BackfillResult(int calls, int filled) {
    }

    private final AlbumRepository albumRepository;
    private final ItunesClient itunesClient;
    private final AlbumReleaseWriter writer;
    private final ThrottledCaller itunesCaller;
    private final ReleaseSyncProperties properties;
    private final AtomicBoolean running = new AtomicBoolean(false);

    public AlbumReleaseBackfillService(
            AlbumRepository albumRepository,
            ItunesClient itunesClient,
            AlbumReleaseWriter writer,
            @Qualifier(CatalogConfig.ITUNES_BATCH_CALLER) ThrottledCaller itunesCaller,
            ReleaseSyncProperties properties) {
        this.albumRepository = albumRepository;
        this.itunesClient = itunesClient;
        this.writer = writer;
        this.itunesCaller = itunesCaller;
        this.properties = properties;
    }

    @Transactional(propagation = Propagation.NEVER)
    public BackfillResult fill() {
        return fill(properties.backfillMaxCalls());
    }

    // 조회가 실패하면 그 시점에서 실행을 접어 호출 제한을 더 건드리지 않음
    @Transactional(propagation = Propagation.NEVER)
    public BackfillResult fill(int maxCalls) {
        if (maxCalls <= 0) {
            return new BackfillResult(0, 0);
        }
        if (!running.compareAndSet(false, true)) {
            log.warn("발매일 채우기가 이미 실행 중이어서 건너뜁니다.");
            return new BackfillResult(0, 0);
        }
        int[] remainingCalls = {maxCalls};
        int filled = 0;
        try {
            LocalDateTime checkedBefore = LocalDateTime.now().minusDays(properties.backfillRetryDays());
            List<Album> candidates = albumRepository.findReleaseBackfillCandidates(checkedBefore,
                    PageRequest.of(0, maxCalls * ItunesClient.LOOKUP_BATCH_SIZE));
            // 앨범을 가져온 스토어별로 묶어 조회. 스토어를 모르는 앨범은 빈 키
            Map<String, List<Long>> byStore = new LinkedHashMap<>();
            for (Album album : candidates) {
                byStore.computeIfAbsent(album.getStoreCountry() == null ? "" : album.getStoreCountry(),
                        key -> new ArrayList<>()).add(album.getItunesCollectionId());
            }
            for (Map.Entry<String, List<Long>> group : byStore.entrySet()) {
                List<Long> ids = group.getValue();
                for (int from = 0; from < ids.size() && remainingCalls[0] > 0;
                        from += ItunesClient.LOOKUP_BATCH_SIZE) {
                    List<Long> batch = ids.subList(from, Math.min(from + ItunesClient.LOOKUP_BATCH_SIZE, ids.size()));
                    filled += fillBatch(group.getKey(), batch, remainingCalls);
                }
            }
        } catch (RuntimeException e) {
            // 예외 메시지에 요청 주소가 담길 수 있어 종류만 기록
            log.warn("발매일 채우기 중 조회 실패, 이번 실행을 접습니다: {}", e.getClass().getSimpleName());
        } finally {
            running.set(false);
        }
        int calls = maxCalls - remainingCalls[0];
        log.info("발매일 채우기 완료: 호출 {}회, 채운 앨범 {}개", calls, filled);
        return new BackfillResult(calls, filled);
    }

    private int fillBatch(String store, List<Long> batch, int[] remainingCalls) {
        String country = store.isEmpty() ? null : store;
        Map<Long, Album> fresh = lookUpAll(batch, country, remainingCalls);
        List<Long> decided = new ArrayList<>(batch);
        // 스토어를 모르는 앨범은 기본 스토어에 없다는 것만으로 미루지 않고 KR 스토어에서 한 번 더 확인
        List<Long> missing = batch.stream().filter(id -> !fresh.containsKey(id)).toList();
        if (country == null && !missing.isEmpty()) {
            if (remainingCalls[0] > 0) {
                fresh.putAll(lookUpAll(missing, "KR", remainingCalls));
            } else {
                decided.removeAll(missing);
            }
        }
        return writer.apply(decided, fresh, LocalDateTime.now());
    }

    private Map<Long, Album> lookUpAll(List<Long> batch, String country, int[] remainingCalls) {
        remainingCalls[0]--;
        List<ItunesResultDto> results = itunesCaller.call(() -> itunesClient.lookupMany(batch, country));
        Map<Long, Album> albums = new HashMap<>();
        for (ItunesResultDto result : results) {
            if ("collection".equals(result.getWrapperType()) && batch.contains(result.getCollectionId())) {
                albums.put(result.getCollectionId(), result.toAlbum());
            }
        }
        return albums;
    }
}
