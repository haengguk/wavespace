package io.github.haengguk.wavespace.media;

import java.util.List;

public interface MediaStorage {

    void put(String key, byte[] bytes, String contentType, String cacheControl);

    // 실패는 경고 로그만 남기고 예외를 던지지 않음. 지웠으면 true
    boolean delete(String key);

    // prefix 아래 전체 목록. 고아 정리처럼 드물게 도는 작업 전용
    List<StoredObject> list(String prefix);
}
