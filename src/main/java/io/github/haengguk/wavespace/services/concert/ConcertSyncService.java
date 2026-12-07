package io.github.haengguk.wavespace.services.concert;

import io.github.haengguk.wavespace.config.ConcertConfig;
import io.github.haengguk.wavespace.config.ConcertSyncProperties;
import io.github.haengguk.wavespace.services.catalog.ThrottledCaller;
import io.github.haengguk.wavespace.services.concert.ConcertWriter.ListingResult;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.annotation.Qualifier;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Propagation;
import org.springframework.transaction.annotation.Transactional;

import java.time.Clock;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.util.ArrayList;
import java.util.HashSet;
import java.util.List;
import java.util.Optional;
import java.util.Set;
import java.util.concurrent.atomic.AtomicBoolean;

// KOPIS 공연 동기화. 매일 전체 목록으로 새 공연을 찾고, 지난 실행 이후 수정된 공연은 afterdate 목록으로 찾음.
// 목록에는 출연진이 없어 상세는 실행당 상한 안에서 날짜가 가까운 공연부터 받음. 끝나면 아티스트 매칭
@Slf4j
@Service
public class ConcertSyncService {

    public static final String CURSOR_NAME = "kopis-concerts";
    // 창 하나가 수천 건이 되는 일은 없어 무한 반복 방지용 상한
    private static final int MAX_PAGES_PER_WINDOW = 50;
    // 공연 하나에 상세와 시설 조회가 최대 두 번
    private static final int CALLS_PER_CONCERT = 2;

    // skipReason이 있으면 실행하지 않음. 없는데 listed가 false면 목록 조회 실패
    public record SyncResult(boolean listed, int created, int changed, int detailed, int missing, int venues,
            String skipReason) {

        static SyncResult skipped(String reason) {
            return new SyncResult(false, 0, 0, 0, 0, 0, reason);
        }
    }

    record Window(LocalDate from, LocalDate to) {
    }

    private final KopisClient kopisClient;
    private final ConcertWriter writer;
    private final ConcertMatchService matchService;
    private final ThrottledCaller caller;
    private final ConcertSyncProperties properties;
    private final Clock clock;
    private final AtomicBoolean running = new AtomicBoolean(false);

    public ConcertSyncService(KopisClient kopisClient, ConcertWriter writer, ConcertMatchService matchService,
            @Qualifier(ConcertConfig.KOPIS_CALLER) ThrottledCaller caller, ConcertSyncProperties properties,
            Clock clock) {
        this.kopisClient = kopisClient;
        this.writer = writer;
        this.matchService = matchService;
        this.caller = caller;
        this.properties = properties;
        this.clock = clock;
    }

    @Transactional(propagation = Propagation.NEVER)
    public SyncResult sync() {
        if (!kopisClient.configured()) {
            log.info("KOPIS 서비스 키가 없어 공연 동기화를 건너뜁니다.");
            return SyncResult.skipped("KOPIS 서비스 키가 없어 건너뜀");
        }
        if (!running.compareAndSet(false, true)) {
            log.warn("공연 동기화가 이미 실행 중이어서 건너뜁니다.");
            return SyncResult.skipped("이미 실행 중이라 건너뜀");
        }
        try {
            SyncResult result = run();
            log.info("공연 동기화 완료: 목록 {}, 신규 {}건, 변경 {}건, 상세 {}건, 상세 없음 {}건, 시설 {}건",
                    result.listed() ? "성공" : "중단", result.created(), result.changed(), result.detailed(),
                    result.missing(), result.venues());
            match();
            return result;
        } finally {
            running.set(false);
        }
    }

    // KOPIS 호출이 중간에 실패해도 이미 저장한 공연과 그날 바뀐 별칭은 매칭. 매칭 실패는 동기화 결과와 별개
    private void match() {
        try {
            matchService.matchSince(LocalDate.now(clock).minusDays(properties.pastDays()));
        } catch (RuntimeException e) {
            log.error("공연-아티스트 매칭 실패: {}", e.getClass().getSimpleName());
        }
    }

    private SyncResult run() {
        LocalDate today = LocalDate.now(clock);
        LocalDateTime now = LocalDateTime.now(clock);
        List<Window> windows = windows(today.minusDays(properties.pastDays()),
                today.plusDays(properties.futureDays()), properties.windowDays());
        Optional<LocalDate> cursor = writer.cursorDate(CURSOR_NAME);
        int[] listing = new int[2];
        try {
            for (String genre : properties.genres()) {
                for (Window window : windows) {
                    listWindow(genre, window, null, now, listing);
                }
                // 경계일에 수정된 공연이 빠지지 않도록 하루 겹침
                if (cursor.isPresent()) {
                    LocalDate updatedAfter = cursor.get().minusDays(1);
                    for (Window window : windows) {
                        listWindow(genre, window, updatedAfter, now, listing);
                    }
                }
            }
        } catch (RuntimeException e) {
            // 저장한 공연은 두고 기준일은 그대로. 다음 실행이 같은 기간을 다시 확인
            logFailure("목록", e);
            return new SyncResult(false, listing[0], listing[1], 0, 0, 0, null);
        }
        writer.advanceCursor(CURSOR_NAME, today, now);
        int[] details = fetchDetails(today, now);
        return new SyncResult(true, listing[0], listing[1], details[0], details[1], details[2], null);
    }

    private void listWindow(String genre, Window window, LocalDate updatedAfter, LocalDateTime now, int[] totals) {
        for (int page = 1; page <= MAX_PAGES_PER_WINDOW; page++) {
            int current = page;
            KopisListPage result = caller.call(() -> kopisClient.fetchConcerts(genre, window.from(), window.to(),
                    current, updatedAfter));
            if (!result.concerts().isEmpty()) {
                ListingResult saved = writer.saveListings(result.concerts(), updatedAfter != null, now);
                totals[0] += saved.created();
                totals[1] += saved.changed();
            }
            if (result.rowCount() < KopisClient.MAX_ROWS) {
                return;
            }
        }
        log.warn("KOPIS 목록 {}~{}가 {}페이지를 넘어 나머지를 건너뜁니다.", window.from(), window.to(),
                MAX_PAGES_PER_WINDOW);
    }

    // 결과: 상세 반영 수, 상세 없음 수, 시설 조회 수
    private int[] fetchDetails(LocalDate today, LocalDateTime now) {
        int budget = properties.maxDetailCallsPerRun();
        List<String> pending = writer.findDetailPending(today.minusDays(properties.pastDays()), today, budget);
        Set<String> venuesChecked = new HashSet<>();
        int calls = 0;
        int detailed = 0;
        int missing = 0;
        int venues = 0;
        for (String kopisId : pending) {
            if (calls + CALLS_PER_CONCERT > budget) {
                break;
            }
            try {
                calls++;
                Optional<KopisConcertDetail> detail = caller.call(() -> kopisClient.fetchConcert(kopisId));
                if (detail.isEmpty()) {
                    writer.markDetailMissing(kopisId, now);
                    missing++;
                    continue;
                }
                KopisVenue venue = null;
                String facilityId = detail.get().facilityId();
                if (facilityId != null && venuesChecked.add(facilityId) && venueDue(facilityId, now)) {
                    calls++;
                    venues++;
                    venue = caller.call(() -> kopisClient.fetchVenue(facilityId)).orElse(null);
                }
                writer.applyDetail(detail.get(), venue, now);
                detailed++;
            } catch (RuntimeException e) {
                // 호출 제한을 더 건드리지 않도록 이번 실행은 여기서 중단. 남은 공연은 다음 실행에서
                logFailure("상세", e);
                break;
            }
        }
        if (pending.size() > detailed + missing) {
            log.info("공연 상세 {}건은 다음 실행에서 받습니다.", pending.size() - detailed - missing);
        }
        return new int[] {detailed, missing, venues};
    }

    private boolean venueDue(String facilityId, LocalDateTime now) {
        return writer.venueFetchedAt(facilityId)
                .map(fetchedAt -> fetchedAt.isBefore(now.minus(properties.venueRecheck())))
                .orElse(true);
    }

    static List<Window> windows(LocalDate from, LocalDate to, int windowDays) {
        List<Window> windows = new ArrayList<>();
        for (LocalDate start = from; !start.isAfter(to); start = start.plusDays(windowDays)) {
            LocalDate end = start.plusDays(windowDays - 1L);
            windows.add(new Window(start, end.isAfter(to) ? to : end));
        }
        return windows;
    }

    // 예외 메시지에 서비스 키가 든 요청 주소가 담길 수 있어 종류와 결과 코드만 기록
    private void logFailure(String stage, RuntimeException e) {
        if (e instanceof KopisException kopis && kopis.keyProblem()) {
            log.error("KOPIS 서비스 키가 등록되지 않았거나 만료되었습니다. 키를 확인하세요.");
            return;
        }
        String code = e instanceof KopisException kopis && kopis.code() != null ? " 결과 코드 " + kopis.code() : "";
        log.warn("KOPIS {} 조회 실패로 이번 실행을 중단합니다: {}{}", stage, e.getClass().getSimpleName(), code);
    }
}
