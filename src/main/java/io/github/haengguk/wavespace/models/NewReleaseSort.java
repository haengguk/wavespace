package io.github.haengguk.wavespace.models;

import java.util.Arrays;
import java.util.Optional;

// 신보 목록 정렬. 주소에 쓰는 값은 소문자 코드
public enum NewReleaseSort {
    HOT("hot"),
    LATEST("latest");

    private final String code;

    NewReleaseSort(String code) {
        this.code = code;
    }

    public String getCode() {
        return code;
    }

    public static Optional<NewReleaseSort> findByCode(String code) {
        return Arrays.stream(values()).filter(sort -> sort.code.equals(code)).findFirst();
    }
}
