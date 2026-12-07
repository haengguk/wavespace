package io.github.haengguk.wavespace.models;

import java.util.Arrays;
import java.util.List;
import java.util.Optional;

// 신보 목록의 발매 형태 범위. ALL은 형태를 따지지 않아 형태를 모르는 앨범도 포함
public enum NewReleaseType {
    ALBUM("album", List.of(RecordType.ALBUM, RecordType.EP)),
    ALL("all", List.of());

    private final String code;
    private final List<RecordType> recordTypes;

    NewReleaseType(String code, List<RecordType> recordTypes) {
        this.code = code;
        this.recordTypes = recordTypes;
    }

    public String getCode() {
        return code;
    }

    // 비어 있으면 형태 조건 없음
    public List<RecordType> getRecordTypes() {
        return recordTypes;
    }

    public static Optional<NewReleaseType> findByCode(String code) {
        return Arrays.stream(values()).filter(type -> type.code.equals(code)).findFirst();
    }
}
