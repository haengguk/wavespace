package io.github.haengguk.wavespace.repositories;

import io.github.haengguk.wavespace.models.UserDailyVisit;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.springframework.transaction.annotation.Transactional;

import java.time.LocalDate;

public interface UserDailyVisitRepository extends JpaRepository<UserDailyVisit, UserDailyVisit.Key> {

    // 서버 재시작이나 동시 갱신으로 같은 날 두 번 들어와도 한 줄만 남음.
    // 탈퇴와 겹친 로그인이 지운 기록을 되살리지 않도록 회원 행을 잠그고 탈퇴하지 않은 회원만 기록
    @Modifying
    @Query(value = """
            insert into user_daily_visits (visit_date, user_id)
            select cast(:visitDate as date), u.id from users u
            where u.id = :userId and u.deleted_at is null
            for share
            on conflict (visit_date, user_id) do nothing
            """, nativeQuery = true)
    int insertIfAbsent(@Param("visitDate") LocalDate visitDate, @Param("userId") Long userId);

    @Transactional
    @Modifying
    @Query(value = "delete from user_daily_visits where visit_date < cast(:cutoff as date)", nativeQuery = true)
    int deleteBefore(@Param("cutoff") LocalDate cutoff);

    @Modifying
    @Query(value = "delete from user_daily_visits where user_id = :userId", nativeQuery = true)
    int deleteAllByUserId(@Param("userId") Long userId);
}
