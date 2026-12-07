package io.github.haengguk.wavespace.services;

import io.github.haengguk.wavespace.exceptions.BusinessException;
import io.github.haengguk.wavespace.exceptions.ErrorCode;
import io.github.haengguk.wavespace.models.PreferredGenre;
import io.github.haengguk.wavespace.models.ReviewSubjectType;

import java.util.List;
import java.util.Locale;

// 순위·리뷰 목록·인기 곡이 같이 쓰는 대상 종류·발매 연도·장르 조건 해석. 오류 문구를 API마다 맞추기 위한 한곳
final class CatalogFilters {

    private static final int MIN_YEAR = 1900;
    private static final int MAX_YEAR = 2100;
    private static final int DECADE_LENGTH = 10;

    private CatalogFilters() {
    }

    // 리뷰 둘러보기·순위의 대상 종류. 아티스트까지 받음
    static ReviewSubjectType reviewSubjectType(String type) {
        try {
            return ReviewSubjectType.valueOf(type == null ? "" : type);
        } catch (IllegalArgumentException e) {
            throw new BusinessException(ErrorCode.BAD_REQUEST, "type은 ALBUM, SONG, ARTIST 중 하나여야 합니다.");
        }
    }

    // 연도 조건이 없으면 null. year와 decade는 같은 범위면 같은 값
    static YearRange yearRange(Integer year, Integer decade) {
        if (year != null && decade != null) {
            throw new BusinessException(ErrorCode.BAD_REQUEST, "year와 decade는 함께 쓸 수 없습니다.");
        }
        if (year != null) {
            requireYearInRange(year, "year");
            return new YearRange(year, year);
        }
        if (decade != null) {
            requireYearInRange(decade, "decade");
            if (decade % DECADE_LENGTH != 0) {
                throw new BusinessException(ErrorCode.BAD_REQUEST, "decade는 10의 배수여야 합니다.");
            }
            return new YearRange(decade, decade + DECADE_LENGTH - 1);
        }
        return null;
    }

    // 비어 있으면 장르 조건 없음
    static PreferredGenre optionalGenre(String code) {
        if (code == null || code.isBlank()) {
            return null;
        }
        return genre(code);
    }

    static PreferredGenre genre(String code) {
        return PreferredGenre.findByCode(code)
                .orElseThrow(() -> new BusinessException(ErrorCode.BAD_REQUEST, "알 수 없는 장르입니다."));
    }

    // iTunes 장르 이름은 소문자로 비교
    static List<String> itunesGenreNames(PreferredGenre genre) {
        if (genre == null) {
            return List.of();
        }
        return genre.getItunesGenres().stream().map(name -> name.toLowerCase(Locale.ROOT)).toList();
    }

    private static void requireYearInRange(int value, String name) {
        if (value < MIN_YEAR || value > MAX_YEAR) {
            throw new BusinessException(ErrorCode.BAD_REQUEST,
                    name + "는 " + MIN_YEAR + "부터 " + MAX_YEAR + " 사이여야 합니다.");
        }
    }

    record YearRange(int from, int to) {
    }
}
