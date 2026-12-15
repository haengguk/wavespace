package io.github.haengguk.wavespace.services;

import io.github.haengguk.wavespace.models.ExternalApi;
import io.github.haengguk.wavespace.repositories.ExternalApiUsageRepository;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Propagation;
import org.springframework.transaction.annotation.Transactional;

import java.time.LocalDate;

// 외부 API 호출 수 기록. 바깥 트랜잭션이 읽기 전용이어도 쓰고, 실패한 문장이 바깥 트랜잭션을 깨지 않도록 늘 별도 트랜잭션
@Component
public class ExternalApiUsageRecorder {

    private final ExternalApiUsageRepository repository;

    public ExternalApiUsageRecorder(ExternalApiUsageRepository repository) {
        this.repository = repository;
    }

    @Transactional(propagation = Propagation.REQUIRES_NEW)
    public void record(ExternalApi api, LocalDate day, boolean sent) {
        repository.add(api, day, sent ? 1 : 0, sent ? 0 : 1);
    }

    @Transactional(propagation = Propagation.REQUIRES_NEW, readOnly = true)
    public int callsOn(ExternalApi api, LocalDate day) {
        return repository.callsOn(api, day);
    }
}
