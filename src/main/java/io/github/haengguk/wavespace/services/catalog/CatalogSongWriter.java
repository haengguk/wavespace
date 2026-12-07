package io.github.haengguk.wavespace.services.catalog;

import io.github.haengguk.wavespace.models.Song;
import io.github.haengguk.wavespace.repositories.SongRepository;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.LocalDateTime;
import java.util.List;
import java.util.Map;

// 재검증 결과를 짧은 트랜잭션으로 반영한다. 곡 행을 잠가 그 사이 들어온 리뷰·좋아요 집계를 덮어쓰지 않는다.
@Service
public class CatalogSongWriter {

    public record Outcome(int updated, int unavailable) {
    }

    private final SongRepository songRepository;

    public CatalogSongWriter(SongRepository songRepository) {
        this.songRepository = songRepository;
    }

    // fresh에 있는 곡은 정보를 갱신하고 ACTIVE로 되돌리며, 없는 곡은 UNAVAILABLE로 표시한다.
    @Transactional
    public Outcome apply(List<Long> checkedTrackIds, Map<Long, Song> fresh, LocalDateTime checkedAt) {
        int updated = 0;
        int unavailable = 0;
        for (Song song : songRepository.findByItunesTrackIdInForUpdate(checkedTrackIds)) {
            Song latest = fresh.get(song.getItunesTrackId());
            if (latest != null) {
                song.applyCatalogMetadata(latest, checkedAt);
                updated++;
            } else {
                song.markUnavailable(checkedAt);
                unavailable++;
            }
        }
        return new Outcome(updated, unavailable);
    }

    // 조회 결과로 판단할 수 없던 곡은 상태를 바꾸지 않고 확인 시각만 남겨 다음 순서로 미룬다.
    @Transactional
    public void stamp(List<Long> trackIds, LocalDateTime checkedAt) {
        for (Song song : songRepository.findByItunesTrackIdInForUpdate(trackIds)) {
            song.setMetadataCheckedAt(checkedAt);
        }
    }
}
