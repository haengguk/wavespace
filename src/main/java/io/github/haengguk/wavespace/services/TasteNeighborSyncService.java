package io.github.haengguk.wavespace.services;

import io.github.haengguk.wavespace.config.TasteProperties;
import io.github.haengguk.wavespace.repositories.TasteMatchRepository;
import io.github.haengguk.wavespace.repositories.TasteMatchRepository.NeighborPair;
import io.github.haengguk.wavespace.repositories.TasteMatchRepository.PairRow;
import lombok.extern.slf4j.Slf4j;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.math.RoundingMode;
import java.time.Clock;
import java.time.LocalDateTime;
import java.util.List;

// 취향 이웃 전체 계산. 한 트랜잭션에서 통째로 비우고 다시 넣어 읽는 쪽은 커밋 전까지 이전 값을 봄
@Slf4j
@Service
public class TasteNeighborSyncService {

    // 저장 열(NUMERIC(4, 2))의 소수 자리
    private static final int GAP_SCALE = 2;

    public record SyncResult(int users, int pairs) {
    }

    private final TasteMatchRepository tasteMatchRepository;
    private final TasteMatchService tasteMatchService;
    private final TasteProperties properties;
    private final Clock clock;

    public TasteNeighborSyncService(TasteMatchRepository tasteMatchRepository, TasteMatchService tasteMatchService,
            TasteProperties properties, Clock clock) {
        this.tasteMatchRepository = tasteMatchRepository;
        this.tasteMatchService = tasteMatchService;
        this.properties = properties;
        this.clock = clock;
    }

    @Transactional
    public SyncResult sync() {
        // 겹쳐 돈 전체 계산끼리 같은 쌍을 두 번 넣거나, 계산 도중 탈퇴한 사람의 줄이 다시 들어가지 않도록 먼저 잠금
        tasteMatchRepository.lockNeighborsForRebuild();
        List<PairRow> pairs = tasteMatchRepository.findAllPairs(properties.minOverlap());
        int users = tasteMatchRepository.countScoredUsers();

        // 퍼센트는 프로필과 같은 식에 줄이기 전 별점 차를 넣어 계산. 저장하는 별점 차만 열 자릿수로 줄임
        List<NeighborPair> neighbors = pairs.stream()
                .map(pair -> {
                    int percent = tasteMatchService.matchPercent(pair.gapHalf());
                    return new NeighborPair(pair.userId(), pair.neighborId(), pair.overlapCount(),
                            pair.gapHalf().setScale(GAP_SCALE, RoundingMode.HALF_UP), percent,
                            tasteMatchService.rankScore(percent, pair.overlapCount()));
                })
                .toList();
        tasteMatchRepository.deleteAllNeighbors();
        tasteMatchRepository.insertNeighbors(neighbors, LocalDateTime.now(clock));

        SyncResult result = new SyncResult(users, neighbors.size());
        log.info("취향 이웃 계산 완료: 점수가 있는 사용자 {}명, 이웃 {}쌍", result.users(), result.pairs());
        return result;
    }
}
