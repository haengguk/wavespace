package io.github.haengguk.wavespace.models;

import java.util.Arrays;
import java.util.Optional;

// 순위 정렬. 주소에 쓰는 값은 소문자 코드
public enum RankingSort {
    RATING("rating"),
    POPULAR("popular"),
    WEEK("week");

    private final String code;

    RankingSort(String code) {
        this.code = code;
    }

    public String getCode() {
        return code;
    }

    public static Optional<RankingSort> findByCode(String code) {
        return Arrays.stream(values()).filter(sort -> sort.code.equals(code)).findFirst();
    }
}
