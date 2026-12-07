package io.github.haengguk.wavespace.services;

import com.github.benmanes.caffeine.cache.Cache;
import com.github.benmanes.caffeine.cache.Caffeine;
import io.github.haengguk.wavespace.repositories.UserDailyVisitRepository;
import lombok.extern.slf4j.Slf4j;
import org.springframework.stereotype.Component;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.TransactionDefinition;
import org.springframework.transaction.support.TransactionSynchronization;
import org.springframework.transaction.support.TransactionSynchronizationManager;
import org.springframework.transaction.support.TransactionTemplate;

import java.time.Clock;
import java.time.Duration;
import java.time.LocalDate;

// 세션이 만들어지거나 이어질 때(로그인·토큰 갱신) 회원의 그날 방문을 한 줄로 기록
@Slf4j
@Component
public class VisitRecorder {

    // 날짜가 바뀌는 시점의 기억을 넉넉히 덮는 보관 시간과 지인 규모를 크게 넘는 상한
    private static final Duration REMEMBER_FOR = Duration.ofHours(26);
    private static final long MAX_REMEMBERED = 50_000;

    private final UserDailyVisitRepository repository;
    private final TransactionTemplate separateTransaction;
    private final Clock clock;
    private final Cache<VisitKey, Boolean> recorded = Caffeine.newBuilder()
            .expireAfterWrite(REMEMBER_FOR)
            .maximumSize(MAX_REMEMBERED)
            .build();

    public VisitRecorder(UserDailyVisitRepository repository, PlatformTransactionManager transactionManager,
            Clock clock) {
        this.repository = repository;
        this.separateTransaction = new TransactionTemplate(transactionManager);
        this.separateTransaction.setPropagationBehavior(TransactionDefinition.PROPAGATION_REQUIRES_NEW);
        this.clock = clock;
    }

    // 로그인·갱신 트랜잭션이 커밋된 뒤에 별도 트랜잭션으로 씀. 같은 트랜잭션에서 막 만든 회원 행을
    // 다른 트랜잭션이 외래 키로 기다리는 교착과, 로그인이 롤백됐는데 방문만 남는 경우 방지
    public void record(Long userId) {
        VisitKey key = new VisitKey(userId, LocalDate.now(clock));
        if (recorded.getIfPresent(key) != null) {
            return;
        }
        if (TransactionSynchronizationManager.isSynchronizationActive()) {
            TransactionSynchronizationManager.registerSynchronization(new TransactionSynchronization() {
                @Override
                public void afterCommit() {
                    write(key);
                }
            });
            return;
        }
        write(key);
    }

    // 방문 기록 실패가 로그인·갱신 실패가 되지 않도록 예외는 경고 로그로만. 값은 로그에 쓰지 않음
    private void write(VisitKey key) {
        try {
            separateTransaction.executeWithoutResult(status -> repository.insertIfAbsent(key.date(), key.userId()));
            recorded.put(key, Boolean.TRUE);
        } catch (RuntimeException e) {
            log.warn("방문 기록 실패: {}", e.getClass().getSimpleName());
        }
    }

    private record VisitKey(Long userId, LocalDate date) {
    }
}
