package io.github.haengguk.wavespace.services;

import io.github.haengguk.wavespace.models.WeeklyDigCreatedBy;
import io.github.haengguk.wavespace.repositories.WeeklyDigRepository;
import io.github.haengguk.wavespace.repositories.WeeklyDigRepository.ItemRow;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Transactional;

import java.time.LocalDate;
import java.time.LocalDateTime;
import java.util.List;
import java.util.Optional;

// 묶음 한 줄과 항목을 한 트랜잭션으로 저장. 같은 주 묶음이 먼저 저장돼 있으면 아무것도 쓰지 않고 빈 값
@Component
public class WeeklyDigWriter {

    private final WeeklyDigRepository repository;

    public WeeklyDigWriter(WeeklyDigRepository repository) {
        this.repository = repository;
    }

    @Transactional
    public Optional<Long> save(Long userId, LocalDate weekStart, WeeklyDigCreatedBy createdBy,
            LocalDateTime createdAt, List<ItemRow> items) {
        Long id = repository.insertIfAbsent(userId, weekStart, createdBy, createdAt);
        if (id == null) {
            return Optional.empty();
        }
        repository.insertItems(id, items);
        return Optional.of(id);
    }
}
