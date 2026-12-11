package io.github.haengguk.wavespace.services;

import io.github.haengguk.wavespace.config.CacheConfig;
import io.github.haengguk.wavespace.dto.NewReleaseItemResponseDto;
import io.github.haengguk.wavespace.models.NewReleaseSort;
import io.github.haengguk.wavespace.repositories.NewReleaseRepository;
import io.github.haengguk.wavespace.repositories.NewReleaseRepository.NewReleaseFilter;
import io.github.haengguk.wavespace.repositories.NewReleaseRepository.NewReleaseOrder;
import io.github.haengguk.wavespace.repositories.NewReleaseRepository.NewReleaseRow;
import org.springframework.cache.annotation.Cacheable;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.Clock;
import java.time.LocalDate;
import java.util.HashSet;
import java.util.List;
import java.util.Locale;
import java.util.Set;

// 캐시가 프록시로 동작하므로 NewReleaseService 안에서 부르지 않고 별도 빈으로 분리
@Service
public class NewReleaseCalculator {

    // 최근 4주. 오늘(한국 시간)까지 포함하며 캐시 유지 시간(10분)만큼 날짜 경계가 늦어질 수 있음
    static final int WINDOW_DAYS = 28;
    // 4주 신보는 수백 개 안쪽이라 상한은 화면 20쪽(24개씩) 분량
    static final int MAX_ITEMS = 480;

    private final NewReleaseRepository newReleaseRepository;
    private final Clock clock;

    public NewReleaseCalculator(NewReleaseRepository newReleaseRepository, Clock clock) {
        this.newReleaseRepository = newReleaseRepository;
        this.clock = clock;
    }

    @Cacheable(cacheNames = CacheConfig.NEW_RELEASES, key = "#condition")
    @Transactional(readOnly = true)
    public NewReleaseSnapshot calculate(NewReleaseCondition condition) {
        LocalDate today = LocalDate.now(clock);
        LocalDate from = today.minusDays(WINDOW_DAYS);
        NewReleaseFilter filter = new NewReleaseFilter(from, today, condition.type().getRecordTypes(),
                CatalogFilters.itunesGenreNames(condition.genre()));
        NewReleaseOrder order = condition.sort() == NewReleaseSort.LATEST ? NewReleaseOrder.LATEST : NewReleaseOrder.HOT;
        // Apple Music은 같은 앨범의 무삭제판·클린판을 따로 등록함. 정렬이 끝난 뒤라 차트에 들거나 반응이 많은 쪽이 남음
        Set<EditionKey> seen = new HashSet<>();
        List<NewReleaseItemResponseDto> items = newReleaseRepository.find(filter, order, MAX_ITEMS).stream()
                .filter(row -> seen.add(EditionKey.of(row)))
                .map(NewReleaseCalculator::item)
                .toList();
        return new NewReleaseSnapshot(items, from, today);
    }

    private record EditionKey(String title, String artist, LocalDate releaseDate) {

        static EditionKey of(NewReleaseRow row) {
            return new EditionKey(normalize(row.title()), normalize(row.artist()), row.releaseDate());
        }

        private static String normalize(String value) {
            return value == null ? "" : value.strip().toLowerCase(Locale.ROOT);
        }
    }

    private static NewReleaseItemResponseDto item(NewReleaseRow row) {
        Double average = row.averageRating() == null ? null : Math.round(row.averageRating() * 10.0) / 10.0;
        return new NewReleaseItemResponseDto(row.itunesCollectionId(), row.title(), row.artist(), row.imageUrl(),
                row.releaseDate(), row.recordType(), row.genre(), (int) row.reactionCount(), average,
                row.krChartRank());
    }
}
