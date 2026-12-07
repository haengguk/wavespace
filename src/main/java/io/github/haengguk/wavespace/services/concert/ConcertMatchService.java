package io.github.haengguk.wavespace.services.concert;

import io.github.haengguk.wavespace.dto.MatchableConcert;
import io.github.haengguk.wavespace.repositories.ArtistAliasRepository;
import io.github.haengguk.wavespace.repositories.ConcertRepository;
import io.github.haengguk.wavespace.services.catalog.ArtistRegistrar;
import io.github.haengguk.wavespace.services.concert.ConcertArtistMatcher.Decision;
import io.github.haengguk.wavespace.services.concert.ConcertMatchWriter.Changes;
import lombok.extern.slf4j.Slf4j;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Propagation;
import org.springframework.transaction.annotation.Transactional;

import java.time.Clock;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.concurrent.locks.ReentrantLock;

// DB 안에서만 도는 매칭. 공연 수천 건과 별칭 수만 개 수준이라 바뀐 공연만 고르지 않고 기간 안 공연을 매번 다시 맞춤.
// 그날 새로 들어온 별칭도 그래서 따로 처리하지 않아도 반영
@Slf4j
@Service
public class ConcertMatchService {

    // 트랜잭션 하나에서 다루는 공연 수
    private static final int CHUNK_SIZE = 500;
    // 트랜잭션 하나에서 등록하는 아티스트 수
    private static final int REGISTER_CHUNK = 500;

    public record MatchResult(int concerts, int created, int updated, int removed) {
    }

    private final ArtistAliasRepository aliasRepository;
    private final ConcertRepository concertRepository;
    private final ConcertMatchWriter writer;
    private final ArtistRegistrar registrar;
    private final Clock clock;
    // 정기 매칭과 아티스트 화면에서 시작한 매칭이 같은 연결을 동시에 쓰지 않도록 한 번에 하나만 실행
    private final ReentrantLock lock = new ReentrantLock();

    public ConcertMatchService(ArtistAliasRepository aliasRepository, ConcertRepository concertRepository,
            ConcertMatchWriter writer, ArtistRegistrar registrar, Clock clock) {
        this.aliasRepository = aliasRepository;
        this.concertRepository = concertRepository;
        this.writer = writer;
        this.registrar = registrar;
        this.clock = clock;
    }

    @Transactional(propagation = Propagation.NEVER)
    public MatchResult matchSince(LocalDate since) {
        lock.lock();
        try {
            return match(since);
        } finally {
            lock.unlock();
        }
    }

    private MatchResult match(LocalDate since) {
        prepareArtists();
        ArtistAliasIndex index = new ArtistAliasIndex(aliasRepository.findAllForMatching());
        List<MatchableConcert> concerts = concertRepository.findMatchable(since);
        LocalDateTime now = LocalDateTime.now(clock);
        int created = 0;
        int updated = 0;
        int removed = 0;
        for (int from = 0; from < concerts.size(); from += CHUNK_SIZE) {
            Map<Long, List<Decision>> decisions = new LinkedHashMap<>();
            for (MatchableConcert concert : concerts.subList(from, Math.min(from + CHUNK_SIZE, concerts.size()))) {
                decisions.put(concert.id(), ConcertArtistMatcher.match(concert.title(), concert.castText(), index));
            }
            Changes changes = writer.apply(decisions, now);
            created += changes.created();
            updated += changes.updated();
            removed += changes.removed();
        }
        log.info("공연-아티스트 매칭 완료: 공연 {}건, 새 연결 {}건, 변경 {}건, 삭제 {}건", concerts.size(), created, updated,
                removed);
        return new MatchResult(concerts.size(), created, updated, removed);
    }

    // 사진 수집이 꺼져 있거나 아직 못 본 아티스트도 iTunes 이름으로는 맞춰지도록 등록과 이름 별칭을 먼저 채움
    private void prepareArtists() {
        int registered = 0;
        int batch;
        do {
            batch = registrar.registerNewArtists(REGISTER_CHUNK);
            registered += batch;
        } while (batch == REGISTER_CHUNK);
        int named = registrar.addMissingNameAliases();
        if (registered > 0 || named > 0) {
            log.info("공연 매칭 전 아티스트 준비: 새 아티스트 {}명, 이름 별칭 {}개", registered, named);
        }
    }
}
