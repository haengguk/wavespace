package io.github.haengguk.wavespace.services;

import io.github.haengguk.wavespace.dto.SimilarArtistDto;
import io.github.haengguk.wavespace.dto.SimilarArtistsResponseDto;
import io.github.haengguk.wavespace.models.Artist;
import io.github.haengguk.wavespace.models.ArtistImageStatus;
import io.github.haengguk.wavespace.models.ArtistSimilar;
import io.github.haengguk.wavespace.repositories.ArtistRepository;
import io.github.haengguk.wavespace.repositories.ArtistReviewStats;
import io.github.haengguk.wavespace.repositories.ArtistSimilarRepository;
import io.github.haengguk.wavespace.repositories.ReviewRepository;
import io.github.haengguk.wavespace.services.catalog.ArtistSimilarOnDemandService;
import io.github.haengguk.wavespace.services.catalog.ArtistSimilarSyncService;
import org.springframework.data.domain.PageRequest;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.function.Function;
import java.util.stream.Collectors;

// 아티스트 화면의 비슷한 아티스트. 수집할 차례면 즉시 수집 큐에 넣고 저장된 목록으로 바로 응답
@Service
public class ArtistSimilarService {

    // 같은 아티스트로 연결된 MBID가 여럿일 수 있어 화면 수보다 넉넉히 읽음
    private static final int READ_LIMIT = ArtistSimilarSyncService.LINKED_TARGET * 2;

    private final ArtistRepository artistRepository;
    private final ArtistSimilarRepository similarRepository;
    private final ReviewRepository reviewRepository;
    private final ArtistSimilarSyncService syncService;
    private final ArtistSimilarOnDemandService onDemand;
    private final ArtistMediaResolver artistMedia;

    public ArtistSimilarService(ArtistRepository artistRepository, ArtistSimilarRepository similarRepository,
            ReviewRepository reviewRepository, ArtistSimilarSyncService syncService,
            ArtistSimilarOnDemandService onDemand, ArtistMediaResolver artistMedia) {
        this.artistRepository = artistRepository;
        this.similarRepository = similarRepository;
        this.reviewRepository = reviewRepository;
        this.syncService = syncService;
        this.onDemand = onDemand;
        this.artistMedia = artistMedia;
    }

    @Transactional(readOnly = true)
    public SimilarArtistsResponseDto getSimilarArtists(Long itunesArtistId) {
        if (!syncService.canCollect()) {
            return SimilarArtistsResponseDto.empty(SimilarArtistsResponseDto.DISABLED);
        }
        Optional<Artist> found = itunesArtistId == null ? Optional.empty()
                : artistRepository.findByItunesArtistId(itunesArtistId);
        if (found.isEmpty()) {
            return SimilarArtistsResponseDto.empty(ArtistImageStatus.NONE.name());
        }
        Artist artist = found.get();
        onDemand.request(artist);

        Map<Long, Artist> shown = new LinkedHashMap<>();
        for (ArtistSimilar similar : similarRepository.findLinkedByArtistId(artist.getId(),
                PageRequest.of(0, READ_LIMIT))) {
            Artist target = similar.getSimilarArtist();
            if (shown.size() < ArtistSimilarSyncService.LINKED_TARGET && !target.getId().equals(artist.getId())) {
                shown.putIfAbsent(target.getId(), target);
            }
        }
        Map<Long, ArtistReviewStats> stats = shown.isEmpty() ? Map.of()
                : reviewRepository.findStatsByArtistIds(shown.keySet()).stream()
                        .collect(Collectors.toMap(ArtistReviewStats::artistId, Function.identity()));
        List<SimilarArtistDto> items = shown.values().stream()
                .map(target -> toDto(target, stats.get(target.getId())))
                .toList();
        return new SimilarArtistsResponseDto(artist.getSimilarStatus().name(), items);
    }

    private SimilarArtistDto toDto(Artist artist, ArtistReviewStats stats) {
        long reviewCount = stats == null ? 0 : stats.reviewCount();
        Double average = stats == null ? null : stats.averageRating();
        return new SimilarArtistDto(artist.getItunesArtistId(), artist.getName(), artistMedia.image(artist),
                reviewCount, average == null ? 0 : average);
    }
}
