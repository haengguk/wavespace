package io.github.haengguk.wavespace.services.concert;

import io.github.haengguk.wavespace.models.CatalogStatus;
import io.github.haengguk.wavespace.models.Concert;
import io.github.haengguk.wavespace.models.ConcertVenue;
import io.github.haengguk.wavespace.models.ExternalSyncCursor;
import io.github.haengguk.wavespace.repositories.ConcertRepository;
import io.github.haengguk.wavespace.repositories.ConcertVenueRepository;
import io.github.haengguk.wavespace.repositories.ExternalSyncCursorRepository;
import org.springframework.data.domain.PageRequest;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Transactional;

import java.time.LocalDate;
import java.time.LocalDateTime;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.function.Function;
import java.util.stream.Collectors;

// 외부 호출이 끝난 결과만 짧은 트랜잭션으로 반영
@Component
public class ConcertWriter {

    public record ListingResult(int created, int changed) {
    }

    private final ConcertRepository concertRepository;
    private final ConcertVenueRepository venueRepository;
    private final ExternalSyncCursorRepository cursorRepository;

    public ConcertWriter(ConcertRepository concertRepository, ConcertVenueRepository venueRepository,
            ExternalSyncCursorRepository cursorRepository) {
        this.concertRepository = concertRepository;
        this.venueRepository = venueRepository;
        this.cursorRepository = cursorRepository;
    }

    // 목록 한 페이지 반영. modified면 KOPIS가 수정됐다고 알린 목록이라 값이 같아도 상세를 다시 받음
    @Transactional
    public ListingResult saveListings(List<KopisConcertSummary> summaries, boolean modified, LocalDateTime now) {
        Map<String, Concert> existing = concertRepository
                .findByKopisIdIn(summaries.stream().map(KopisConcertSummary::kopisId).distinct().toList())
                .stream()
                .collect(Collectors.toMap(Concert::getKopisId, Function.identity()));
        int created = 0;
        int changed = 0;
        for (KopisConcertSummary summary : summaries) {
            Concert concert = existing.get(summary.kopisId());
            if (concert == null) {
                concert = concertRepository.save(new Concert(summary.kopisId(), summary.listing(), now));
                existing.put(summary.kopisId(), concert);
                created++;
                continue;
            }
            // 권리자 요청으로 내린 공연은 다시 받지 않음
            if (concert.getCatalogStatus() == CatalogStatus.REMOVED) {
                continue;
            }
            boolean updated = concert.updateListing(summary.listing(), now);
            if (!updated && modified && concert.getDetailFetchedAt() != null) {
                concert.markDetailStale(now);
                updated = true;
            }
            if (updated) {
                changed++;
            }
        }
        return new ListingResult(created, changed);
    }

    @Transactional(readOnly = true)
    public List<String> findDetailPending(LocalDate since, LocalDate today, int limit) {
        if (limit <= 0) {
            return List.of();
        }
        List<String> pending = new ArrayList<>(concertRepository.findUpcomingDetailPending(today,
                PageRequest.of(0, limit)));
        if (pending.size() < limit) {
            pending.addAll(concertRepository.findPastDetailPending(since, today,
                    PageRequest.of(0, limit - pending.size())));
        }
        return pending;
    }

    @Transactional(readOnly = true)
    public Optional<LocalDateTime> venueFetchedAt(String facilityId) {
        return venueRepository.findByKopisFacilityId(facilityId).map(ConcertVenue::getFetchedAt);
    }

    // venue가 null이면 이번 실행에서 시설을 다시 받지 않은 것. 저장된 시설이 있으면 그대로 연결
    @Transactional
    public void applyDetail(KopisConcertDetail detail, KopisVenue venue, LocalDateTime now) {
        Optional<Concert> found = concertRepository.findByKopisId(detail.kopisId());
        if (found.isEmpty() || found.get().getCatalogStatus() == CatalogStatus.REMOVED) {
            return;
        }
        ConcertVenue concertVenue = null;
        if (detail.facilityId() != null) {
            concertVenue = venueRepository.findByKopisFacilityId(detail.facilityId()).orElse(null);
            if (venue != null && venue.facilityId().equals(detail.facilityId())) {
                if (concertVenue == null) {
                    concertVenue = venueRepository.save(new ConcertVenue(venue.facilityId(), venue.name(), now));
                }
                concertVenue.update(venue.name(), venue.address(), venue.latitude(), venue.longitude(),
                        venue.homepageUrl(), now);
            }
        }
        found.get().applyDetail(detail.listing(), concertVenue, detail.details(), now);
    }

    @Transactional
    public void markDetailMissing(String kopisId, LocalDateTime now) {
        concertRepository.findByKopisId(kopisId).ifPresent(concert -> {
            if (concert.getCatalogStatus() != CatalogStatus.REMOVED) {
                concert.markDetailMissing(now);
            }
        });
    }

    @Transactional(readOnly = true)
    public Optional<LocalDate> cursorDate(String name) {
        return cursorRepository.findById(name).map(ExternalSyncCursor::getCursorDate);
    }

    @Transactional
    public void advanceCursor(String name, LocalDate cursorDate, LocalDateTime now) {
        cursorRepository.findById(name).ifPresentOrElse(
                cursor -> cursor.advance(cursorDate, now),
                () -> cursorRepository.save(new ExternalSyncCursor(name, cursorDate, now)));
    }
}
