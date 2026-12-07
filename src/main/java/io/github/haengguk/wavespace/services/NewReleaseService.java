package io.github.haengguk.wavespace.services;

import io.github.haengguk.wavespace.dto.NewReleaseItemResponseDto;
import io.github.haengguk.wavespace.dto.NewReleasePageResponseDto;
import io.github.haengguk.wavespace.exceptions.BusinessException;
import io.github.haengguk.wavespace.exceptions.ErrorCode;
import io.github.haengguk.wavespace.models.NewReleaseSort;
import io.github.haengguk.wavespace.models.NewReleaseType;
import io.github.haengguk.wavespace.models.PreferredGenre;
import org.springframework.stereotype.Service;

import java.util.List;

@Service
public class NewReleaseService {

    public static final int DEFAULT_PAGE_SIZE = 24;
    private static final int MAX_PAGE_SIZE = 48;

    private final NewReleaseCalculator newReleaseCalculator;

    public NewReleaseService(NewReleaseCalculator newReleaseCalculator) {
        this.newReleaseCalculator = newReleaseCalculator;
    }

    // 조건 검증은 캐시 앞에서 끝내 잘못된 요청이 캐시 키와 집계 쿼리를 쓰지 않게 함.
    // 캐시에는 조건별 정렬 결과 전체를 두고 페이지는 잘라서 응답
    public NewReleasePageResponseDto getNewReleases(String sort, String type, String genre, int page, int size) {
        NewReleaseSort releaseSort = parseSort(sort);
        NewReleaseType releaseType = parseType(type);
        PreferredGenre preferredGenre = CatalogFilters.optionalGenre(genre);
        NewReleaseSnapshot snapshot = newReleaseCalculator.calculate(
                new NewReleaseCondition(releaseSort, releaseType, preferredGenre));

        int pageSize = size < 1 ? DEFAULT_PAGE_SIZE : Math.min(size, MAX_PAGE_SIZE);
        int pageNumber = Math.max(page, 0);
        List<NewReleaseItemResponseDto> all = snapshot.items();
        long start = (long) pageNumber * pageSize;
        List<NewReleaseItemResponseDto> items = start >= all.size()
                ? List.of()
                : all.subList((int) start, (int) Math.min(start + pageSize, all.size()));
        int totalPages = (all.size() + pageSize - 1) / pageSize;
        return new NewReleasePageResponseDto(items, pageNumber, pageSize, all.size(), totalPages,
                releaseSort.getCode(), releaseType.getCode(), snapshot.from(), snapshot.to());
    }

    // 비어 있으면 화제순
    private NewReleaseSort parseSort(String sort) {
        if (sort == null || sort.isBlank()) {
            return NewReleaseSort.HOT;
        }
        return NewReleaseSort.findByCode(sort)
                .orElseThrow(() -> new BusinessException(ErrorCode.BAD_REQUEST, "sort는 hot, latest 중 하나여야 합니다."));
    }

    // 비어 있으면 앨범·EP만
    private NewReleaseType parseType(String type) {
        if (type == null || type.isBlank()) {
            return NewReleaseType.ALBUM;
        }
        return NewReleaseType.findByCode(type)
                .orElseThrow(() -> new BusinessException(ErrorCode.BAD_REQUEST, "type은 album, all 중 하나여야 합니다."));
    }
}
