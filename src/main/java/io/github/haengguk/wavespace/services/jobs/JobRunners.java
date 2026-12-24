package io.github.haengguk.wavespace.services.jobs;

import io.github.haengguk.wavespace.models.Job;
import io.github.haengguk.wavespace.services.AvatarOrphanCleanupService;
import io.github.haengguk.wavespace.services.SongVersionService;
import io.github.haengguk.wavespace.services.TasteNeighborSyncService;
import io.github.haengguk.wavespace.services.WeeklyDigService;
import io.github.haengguk.wavespace.services.catalog.ArtistDigTrackSyncService;
import io.github.haengguk.wavespace.services.catalog.ArtistImageSyncService;
import io.github.haengguk.wavespace.services.catalog.CatalogExpandService;
import io.github.haengguk.wavespace.services.catalog.CatalogSyncService;
import io.github.haengguk.wavespace.services.catalog.ReleaseSyncService;
import io.github.haengguk.wavespace.services.concert.ConcertSyncService;
import org.springframework.stereotype.Component;

import java.util.function.Supplier;

// 수동 실행할 수 있는 작업의 본문. 예약 실행과 수동 실행이 같은 본문과 같은 상한을 씀
@Component
public class JobRunners {

    private final CatalogSyncService catalogSyncService;
    private final ReleaseSyncService releaseSyncService;
    private final ArtistImageSyncService artistImageSyncService;
    private final ArtistDigTrackSyncService artistDigTrackSyncService;
    private final CatalogExpandService catalogExpandService;
    private final ConcertSyncService concertSyncService;
    private final AvatarOrphanCleanupService avatarOrphanCleanupService;
    private final WeeklyDigService weeklyDigService;
    private final TasteNeighborSyncService tasteNeighborSyncService;
    private final SongVersionService songVersionService;

    public JobRunners(CatalogSyncService catalogSyncService, ReleaseSyncService releaseSyncService,
            ArtistImageSyncService artistImageSyncService, ArtistDigTrackSyncService artistDigTrackSyncService,
            CatalogExpandService catalogExpandService, ConcertSyncService concertSyncService,
            AvatarOrphanCleanupService avatarOrphanCleanupService, WeeklyDigService weeklyDigService,
            TasteNeighborSyncService tasteNeighborSyncService, SongVersionService songVersionService) {
        this.catalogSyncService = catalogSyncService;
        this.releaseSyncService = releaseSyncService;
        this.artistImageSyncService = artistImageSyncService;
        this.artistDigTrackSyncService = artistDigTrackSyncService;
        this.catalogExpandService = catalogExpandService;
        this.concertSyncService = concertSyncService;
        this.avatarOrphanCleanupService = avatarOrphanCleanupService;
        this.weeklyDigService = weeklyDigService;
        this.tasteNeighborSyncService = tasteNeighborSyncService;
        this.songVersionService = songVersionService;
    }

    public Supplier<JobOutcome> body(Job job) {
        return switch (job) {
            case CHART_SYNC -> () -> JobOutcomes.charts(catalogSyncService.syncCharts());
            case CATALOG_REVALIDATE -> () -> JobOutcomes.revalidation(catalogSyncService.revalidate());
            case RELEASE_SYNC -> () -> JobOutcomes.releases(releaseSyncService.sync());
            case ARTIST_IMAGE_SYNC -> () -> JobOutcomes.artistImages(artistImageSyncService.syncImages());
            case DIG_POOL_SYNC -> () -> JobOutcomes.digPool(artistDigTrackSyncService.syncPool());
            case CATALOG_EXPAND -> () -> JobOutcomes.catalogExpand(catalogExpandService.expand());
            case CONCERT_SYNC -> () -> JobOutcomes.concerts(concertSyncService.sync());
            case WEEKLY_DIG -> () -> JobOutcomes.weeklyDig(weeklyDigService.runBatch());
            case TASTE_NEIGHBOR_SYNC -> () -> JobOutcomes.tasteNeighbors(tasteNeighborSyncService.sync());
            case SONG_VERSION_LINK -> () -> JobOutcomes.songVersions(songVersionService.linkAll());
            case AVATAR_ORPHAN_CLEANUP -> () -> JobOutcomes.avatarOrphans(avatarOrphanCleanupService.cleanup());
            case REFRESH_TOKEN_CLEANUP, EMAIL_TOKEN_CLEANUP, STATS_RETENTION ->
                    throw new IllegalArgumentException("정리 작업은 예약으로만 실행: " + job);
        };
    }
}
