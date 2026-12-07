package io.github.haengguk.wavespace.services;

import io.github.haengguk.wavespace.dto.NewReleaseItemResponseDto;

import java.time.LocalDate;
import java.util.List;

// 조건별 정렬 결과와 계산에 쓴 발매일 범위. 캐시에 담기는 불변 값
record NewReleaseSnapshot(List<NewReleaseItemResponseDto> items, LocalDate from, LocalDate to) {
}
