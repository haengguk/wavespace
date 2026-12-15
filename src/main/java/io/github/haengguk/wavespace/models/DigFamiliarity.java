package io.github.haengguk.wavespace.models;

import java.util.Optional;

// 직접 고르기의 친숙도. 친숙함은 Wavespace에 남긴 기록(리뷰·들은 기록·나중에 듣기·디깅 담기·프로필 픽)으로만 판단
public enum DigFamiliarity {
    // 아는 아티스트 위주. 차트와 아는 아티스트의 다른 곡을 씀
    FAMILIAR,
    // 모르는 아티스트만
    NEW;

    public static Optional<DigFamiliarity> findByCode(String code) {
        for (DigFamiliarity familiarity : values()) {
            if (familiarity.name().equals(code)) {
                return Optional.of(familiarity);
            }
        }
        return Optional.empty();
    }
}
