package io.github.haengguk.wavespace.repositories;

import io.github.haengguk.wavespace.models.UserDailyVisit;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.springframework.transaction.annotation.Transactional;

import java.time.LocalDate;

public interface UserDailyVisitRepository extends JpaRepository<UserDailyVisit, UserDailyVisit.Key> {

    // 서버 재시작이나 동시 갱신으로 같은 날 두 번 들어와도 한 줄만 남음
    @Modifying
    @Query(value = """
            insert into user_daily_visits (visit_date, user_id)
            values (cast(:visitDate as date), cast(:userId as bigint))
            on conflict (visit_date, user_id) do nothing
            """, nativeQuery = true)
    int insertIfAbsent(@Param("visitDate") LocalDate visitDate, @Param("userId") Long userId);

    @Transactional
    @Modifying
    @Query(value = "delete from user_daily_visits where visit_date < cast(:cutoff as date)", nativeQuery = true)
    int deleteBefore(@Param("cutoff") LocalDate cutoff);
}
