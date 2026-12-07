package io.github.haengguk.wavespace.services;

import io.github.haengguk.wavespace.dto.RankingItemResponseDto;

import java.util.List;

// 조건별 최대 100위까지의 계산 결과. 캐시에 담기는 불변 값
record RankingSnapshot(List<RankingItemResponseDto> items, double globalAverage) {
}
