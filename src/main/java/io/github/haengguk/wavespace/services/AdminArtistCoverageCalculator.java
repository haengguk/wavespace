package io.github.haengguk.wavespace.services;

import io.github.haengguk.wavespace.config.CacheConfig;
import io.github.haengguk.wavespace.dto.AdminArtistCoverageResponseDto;
import io.github.haengguk.wavespace.repositories.AdminArtistCoverageRepository;
import io.github.haengguk.wavespace.repositories.AdminArtistCoverageRepository.Counts;
import org.springframework.cache.annotation.Cacheable;
import org.springframework.stereotype.Service;

import java.time.Clock;
import java.time.LocalDateTime;

// 권한 확인은 AdminArtistService에서. 캐시는 관리자 통계와 같은 5분
@Service
public class AdminArtistCoverageCalculator {

    private final AdminArtistCoverageRepository repository;
    private final ArtistMediaResolver artistMedia;
    private final Clock clock;

    public AdminArtistCoverageCalculator(AdminArtistCoverageRepository repository, ArtistMediaResolver artistMedia,
            Clock clock) {
        this.repository = repository;
        this.artistMedia = artistMedia;
        this.clock = clock;
    }

    @Cacheable(cacheNames = CacheConfig.ADMIN_STATS, key = "'artist-coverage'")
    public AdminArtistCoverageResponseDto coverage() {
        boolean fanartEnabled = artistMedia.fanartEnabled();
        Counts counts = repository.counts(fanartEnabled);
        return new AdminArtistCoverageResponseDto(AdminStatsCalculator.generatedAt(LocalDateTime.now(clock)),
                counts.artists(), counts.waiting(), fanartEnabled, counts.coverage(), counts.shownPhoto());
    }
}
