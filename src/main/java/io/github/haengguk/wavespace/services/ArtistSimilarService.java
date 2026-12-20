package io.github.haengguk.wavespace.services;

import io.github.haengguk.wavespace.dto.SimilarArtistDto;
import io.github.haengguk.wavespace.dto.SimilarArtistsResponseDto;
import io.github.haengguk.wavespace.models.Artist;
import io.github.haengguk.wavespace.models.ArtistImageStatus;
import io.github.haengguk.wavespace.repositories.ArtistRepository;
import io.github.haengguk.wavespace.repositories.ArtistReviewStats;
import io.github.haengguk.wavespace.repositories.DigCandidateRepository.LinkRow;
import io.github.haengguk.wavespace.repositories.ReviewRepository;
import io.github.haengguk.wavespace.services.DigCandidateFinder.SimilarLinks;
import io.github.haengguk.wavespace.services.catalog.ArtistSimilarOnDemandService;
import io.github.haengguk.wavespace.services.catalog.ArtistSimilarSyncService;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.function.Function;
import java.util.stream.Collectors;
import java.util.stream.Stream;

// 아티스트 화면의 비슷한 아티스트. 수집할 차례면 즉시 수집 큐에 넣고 저장된 목록으로 바로 응답
@Service
public class ArtistSimilarService {

    private final ArtistRepository artistRepository;
    private final DigCandidateFinder digCandidates;
    private final ReviewRepository reviewRepository;
    private final ArtistSimilarSyncService syncService;
    private final ArtistSimilarOnDemandService onDemand;
    private final ArtistMediaResolver artistMedia;

    public ArtistSimilarService(ArtistRepository artistRepository, DigCandidateFinder digCandidates,
            ReviewRepository reviewRepository, ArtistSimilarSyncService syncService,
            ArtistSimilarOnDemandService onDemand, ArtistMediaResolver artistMedia) {
        this.artistRepository = artistRepository;
        this.digCandidates = digCandidates;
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

        // 디깅과 같은 순서. 같은 아티스트로 연결된 MBID가 여럿일 수 있어 겹침 제거
        SimilarLinks links = digCandidates.similarLinks(Map.of(artist.getId(), artist.getItunesArtistId()));
        List<Long> shown = Stream.concat(links.close().stream(), links.distant().stream())
                .map(LinkRow::artistId)
                .distinct()
                .limit(ArtistSimilarSyncService.LINKED_TARGET)
                .toList();
        Map<Long, Artist> targets = artistRepository.findAllById(shown).stream()
                .collect(Collectors.toMap(Artist::getId, Function.identity()));
        Map<Long, ArtistReviewStats> stats = shown.isEmpty() ? Map.of()
                : reviewRepository.findStatsByArtistIds(shown).stream()
                        .collect(Collectors.toMap(ArtistReviewStats::artistId, Function.identity()));
        List<SimilarArtistDto> items = shown.stream()
                .map(id -> toDto(targets.get(id), stats.get(id)))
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
