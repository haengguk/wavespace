package io.github.haengguk.wavespace.services.concert;

import io.github.haengguk.wavespace.models.ConcertArtist;
import io.github.haengguk.wavespace.repositories.ArtistRepository;
import io.github.haengguk.wavespace.repositories.ConcertArtistRepository;
import io.github.haengguk.wavespace.repositories.ConcertRepository;
import io.github.haengguk.wavespace.services.concert.ConcertArtistMatcher.Decision;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Transactional;

import java.time.LocalDateTime;
import java.util.HashMap;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

@Component
public class ConcertMatchWriter {

    public record Changes(int created, int updated, int removed) {
    }

    private final ConcertArtistRepository concertArtistRepository;
    private final ConcertRepository concertRepository;
    private final ArtistRepository artistRepository;

    public ConcertMatchWriter(ConcertArtistRepository concertArtistRepository, ConcertRepository concertRepository,
            ArtistRepository artistRepository) {
        this.concertArtistRepository = concertArtistRepository;
        this.concertRepository = concertRepository;
        this.artistRepository = artistRepository;
    }

    // 공연 묶음 하나의 자동 연결을 이번 결과로 맞춤. 거절했거나 손으로 정한 연결은 그대로 두고,
    // 근거가 사라진 자동 연결은 삭제
    @Transactional
    public Changes apply(Map<Long, List<Decision>> decisionsByConcert, LocalDateTime now) {
        Map<Long, Map<Long, ConcertArtist>> existing = new HashMap<>();
        for (ConcertArtist link : concertArtistRepository.findByConcertIdIn(decisionsByConcert.keySet())) {
            existing.computeIfAbsent(link.getConcert().getId(), key -> new HashMap<>())
                    .put(link.getArtist().getId(), link);
        }
        int created = 0;
        int updated = 0;
        int removed = 0;
        for (Map.Entry<Long, List<Decision>> entry : decisionsByConcert.entrySet()) {
            Map<Long, Decision> wanted = new LinkedHashMap<>();
            for (Decision decision : entry.getValue()) {
                wanted.put(decision.artistId(), decision);
            }
            for (ConcertArtist link : existing.getOrDefault(entry.getKey(), Map.of()).values()) {
                Decision decision = wanted.remove(link.getArtist().getId());
                if (link.pinned()) {
                    continue;
                }
                if (decision == null) {
                    concertArtistRepository.delete(link);
                    removed++;
                } else if (link.updateMatch(decision.status(), decision.source(), decision.alias(), now)) {
                    updated++;
                }
            }
            for (Decision decision : wanted.values()) {
                concertArtistRepository.save(new ConcertArtist(
                        concertRepository.getReferenceById(entry.getKey()),
                        artistRepository.getReferenceById(decision.artistId()),
                        decision.status(), decision.source(), decision.alias()));
                created++;
            }
        }
        return new Changes(created, updated, removed);
    }
}
