package io.github.haengguk.wavespace.models;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import jakarta.persistence.IdClass;
import jakarta.persistence.Table;
import lombok.AccessLevel;
import lombok.AllArgsConstructor;
import lombok.EqualsAndHashCode;
import lombok.Getter;
import lombok.NoArgsConstructor;

import java.io.Serializable;
import java.time.LocalDate;

// 로그인 회원의 하루 한 줄 방문 기록. 쓰기는 UserDailyVisitRepository.insertIfAbsent로만
@Entity
@Getter
@NoArgsConstructor(access = AccessLevel.PROTECTED)
@IdClass(UserDailyVisit.Key.class)
@Table(name = "user_daily_visits")
public class UserDailyVisit {

    @Id
    @Column(name = "visit_date", nullable = false)
    private LocalDate visitDate;

    @Id
    @Column(name = "user_id", nullable = false)
    private Long userId;

    @Getter
    @NoArgsConstructor
    @AllArgsConstructor
    @EqualsAndHashCode
    public static class Key implements Serializable {
        private LocalDate visitDate;
        private Long userId;
    }
}
