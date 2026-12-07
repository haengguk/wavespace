package io.github.haengguk.wavespace.services;

import io.github.haengguk.wavespace.config.RankingProperties;
import io.github.haengguk.wavespace.dto.RankingItemResponseDto;
import io.github.haengguk.wavespace.dto.RankingResponseDto;
import io.github.haengguk.wavespace.exceptions.BusinessException;
import io.github.haengguk.wavespace.exceptions.ErrorCode;
import io.github.haengguk.wavespace.models.PreferredGenre;
import io.github.haengguk.wavespace.models.RankingSort;
import io.github.haengguk.wavespace.models.ReviewSubjectType;
import org.springframework.stereotype.Service;

import java.util.List;

@Service
public class RankingService {

    public static final int DEFAULT_PAGE_SIZE = 50;

    private final RankingCalculator rankingCalculator;
    private final RankingProperties properties;

    public RankingService(RankingCalculator rankingCalculator, RankingProperties properties) {
        this.rankingCalculator = rankingCalculator;
        this.properties = properties;
    }

    // 조건 검증은 캐시 앞에서 끝내 잘못된 요청이 캐시 키와 집계 쿼리를 쓰지 않게 함.
    // 캐시에는 조건별 최대 100위 전체를 두고 페이지는 잘라서 응답.
    public RankingResponseDto getRankings(String type, String sort, Integer year, Integer decade, String genre,
            int page, int size) {
        RankingCondition condition = toCondition(type, sort, year, decade, genre);
        RankingSnapshot snapshot = rankingCalculator.calculate(condition);

        int pageSize = size < 1 ? DEFAULT_PAGE_SIZE : Math.min(size, RankingCalculator.MAX_RANK);
        long start = (long) Math.max(page, 0) * pageSize;
        List<RankingItemResponseDto> all = snapshot.items();
        List<RankingItemResponseDto> items = start >= all.size()
                ? List.of()
                : all.subList((int) start, (int) Math.min(start + pageSize, all.size()));
        return new RankingResponseDto(items, condition.sort().getCode(),
                rankingCalculator.minRatings(condition.sort()), properties.priorWeight(), snapshot.globalAverage());
    }

    private RankingCondition toCondition(String type, String sort, Integer year, Integer decade, String genre) {
        ReviewSubjectType targetType = CatalogFilters.reviewSubjectType(type);
        RankingSort rankingSort = parseSort(sort);
        CatalogFilters.YearRange years = CatalogFilters.yearRange(year, decade);
        PreferredGenre preferredGenre = CatalogFilters.optionalGenre(genre);
        // 값은 검증하되 아티스트에는 연도·장르가 없으므로 받아도 무시
        if (targetType == ReviewSubjectType.ARTIST) {
            return new RankingCondition(targetType, rankingSort, null, null, null);
        }
        return new RankingCondition(targetType, rankingSort, years == null ? null : years.from(),
                years == null ? null : years.to(), preferredGenre);
    }

    // 비어 있으면 평점 순
    private RankingSort parseSort(String sort) {
        if (sort == null || sort.isBlank()) {
            return RankingSort.RATING;
        }
        return RankingSort.findByCode(sort)
                .orElseThrow(() -> new BusinessException(ErrorCode.BAD_REQUEST,
                        "sort는 rating, popular, week 중 하나여야 합니다."));
    }
}
