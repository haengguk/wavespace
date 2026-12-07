package io.github.haengguk.wavespace.services;

import io.github.haengguk.wavespace.models.NewReleaseSort;
import io.github.haengguk.wavespace.models.NewReleaseType;
import io.github.haengguk.wavespace.models.PreferredGenre;

// 캐시 키. genre가 null이면 장르 조건 없음
record NewReleaseCondition(NewReleaseSort sort, NewReleaseType type, PreferredGenre genre) {
}
