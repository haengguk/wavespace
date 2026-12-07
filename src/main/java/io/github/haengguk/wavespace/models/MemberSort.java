package io.github.haengguk.wavespace.models;

import java.util.Arrays;
import java.util.Optional;

// 회원 목록 정렬. 주소에 쓰는 값은 소문자 코드
public enum MemberSort {
    ACTIVE("active"),
    FOLLOWERS("followers"),
    NEW("new");

    private final String code;

    MemberSort(String code) {
        this.code = code;
    }

    public String getCode() {
        return code;
    }

    public static Optional<MemberSort> findByCode(String code) {
        return Arrays.stream(values()).filter(sort -> sort.code.equals(code)).findFirst();
    }
}
