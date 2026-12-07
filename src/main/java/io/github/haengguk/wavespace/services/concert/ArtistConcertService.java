package io.github.haengguk.wavespace.services.concert;

import io.github.haengguk.wavespace.config.ConcertSyncProperties;
import io.github.haengguk.wavespace.dto.ConcertSummaryResponseDto;
import io.github.haengguk.wavespace.models.ConcertStatus;
import io.github.haengguk.wavespace.repositories.ArtistRepository;
import io.github.haengguk.wavespace.repositories.SongRepository;
import io.github.haengguk.wavespace.services.catalog.ItunesArtistResolver;
import lombok.extern.slf4j.Slf4j;
import org.springframework.data.domain.PageRequest;
import org.springframework.stereotype.Service;

import java.time.Clock;
import java.time.LocalDate;
import java.util.List;
import java.util.Optional;

// 차트나 리뷰로 곡이 들어오지 않은 아티스트도 화면을 열면 공연이 붙도록, 처음 조회 때 등록하고 다시 매칭.
// 매칭이 트랜잭션 밖에서 돌아야 하므로 조회 서비스와 분리
@Slf4j
@Service
public class ArtistConcertService {

    private final ConcertQueryService queryService;
    private final ArtistRepository artistRepository;
    private final SongRepository songRepository;
    private final ItunesArtistResolver artistResolver;
    private final ConcertMatchService matchService;
    private final ConcertSyncProperties properties;
    private final Clock clock;

    public ArtistConcertService(ConcertQueryService queryService, ArtistRepository artistRepository,
            SongRepository songRepository, ItunesArtistResolver artistResolver, ConcertMatchService matchService,
            ConcertSyncProperties properties, Clock clock) {
        this.queryService = queryService;
        this.artistRepository = artistRepository;
        this.songRepository = songRepository;
        this.artistResolver = artistResolver;
        this.matchService = matchService;
        this.properties = properties;
        this.clock = clock;
    }

    public List<ConcertSummaryResponseDto> getArtistConcerts(String artistName, Long itunesArtistId,
            ConcertStatus status) {
        Long artistId = itunesArtistId != null ? itunesArtistId : songRepository
                .findArtistIdsByExactName(artistName, PageRequest.of(0, 1)).stream().findFirst().orElse(null);
        if (artistId == null || artistRepository.findByItunesArtistId(artistId).isEmpty()) {
            artistId = registerFromItunes(artistName, artistId);
        }
        return queryService.getArtistConcerts(artistName, artistId, status);
    }

    // iTunes가 실패하면 이번엔 건너뛰고 다음 조회에서 다시 시도
    private Long registerFromItunes(String artistName, Long itunesArtistId) {
        Optional<ItunesArtistResolver.Resolved> resolved;
        try {
            resolved = artistResolver.registerFromItunes(artistName, itunesArtistId);
        } catch (RuntimeException e) {
            log.warn("아티스트 확인용 iTunes 조회 실패로 등록 건너뜀: {}", e.getClass().getSimpleName());
            return itunesArtistId;
        }
        if (resolved.isEmpty()) {
            return itunesArtistId;
        }
        if (resolved.get().created()) {
            rematch();
        }
        return resolved.get().itunesArtistId();
    }

    // 등록은 끝났으므로 매칭이 실패해도 다음 정기 매칭에서 연결
    private void rematch() {
        try {
            matchService.matchSince(LocalDate.now(clock).minusDays(properties.pastDays()));
        } catch (RuntimeException e) {
            log.warn("아티스트 등록 뒤 공연 매칭 실패: {}", e.getClass().getSimpleName(), e);
        }
    }
}
