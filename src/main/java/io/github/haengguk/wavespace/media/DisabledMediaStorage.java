package io.github.haengguk.wavespace.media;

import io.github.haengguk.wavespace.exceptions.BusinessException;
import io.github.haengguk.wavespace.exceptions.ErrorCode;

import java.util.List;

// 저장소 설정이 없는 로컬·테스트 기본값. 지울 객체도 없으므로 삭제는 생략
public class DisabledMediaStorage implements MediaStorage {

    @Override
    public void put(String key, byte[] bytes, String contentType, String cacheControl) {
        throw new BusinessException(ErrorCode.EXTERNAL_API_UNAVAILABLE, "프로필 사진 업로드를 지금 사용할 수 없습니다.");
    }

    @Override
    public boolean delete(String key) {
        return false;
    }

    @Override
    public List<StoredObject> list(String prefix) {
        return List.of();
    }
}
