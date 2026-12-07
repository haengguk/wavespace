package io.github.haengguk.wavespace.services;

import io.github.haengguk.wavespace.exceptions.BusinessException;
import io.github.haengguk.wavespace.exceptions.ErrorCode;
import io.github.haengguk.wavespace.models.MusicListItem;

// 항목 메모의 공백 정리와 길이 검증
final class MusicListNotes {

    private MusicListNotes() {
    }

    static String normalize(String note) {
        if (note == null) {
            return null;
        }
        String trimmed = note.trim();
        if (trimmed.length() > MusicListItem.MAX_NOTE_LENGTH) {
            throw new BusinessException(ErrorCode.BAD_REQUEST,
                    "메모는 " + MusicListItem.MAX_NOTE_LENGTH + "자 이내로 입력해주세요.");
        }
        return trimmed.isEmpty() ? null : trimmed;
    }
}
