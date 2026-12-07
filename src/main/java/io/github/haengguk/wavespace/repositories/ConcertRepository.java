package io.github.haengguk.wavespace.repositories;

import io.github.haengguk.wavespace.dto.MatchableConcert;
import io.github.haengguk.wavespace.models.Concert;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.JpaSpecificationExecutor;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.time.LocalDate;
import java.util.Collection;
import java.util.List;
import java.util.Optional;

public interface ConcertRepository extends JpaRepository<Concert, Long>, JpaSpecificationExecutor<Concert> {

    Optional<Concert> findByKopisId(String kopisId);

    List<Concert> findByKopisIdIn(Collection<String> kopisIds);

    // 상세 대기 중인 다가오는 공연. 날짜가 가까운 것부터
    @Query("""
            select concert.kopisId from Concert concert
            where concert.detailFetchedAt is null
              and concert.catalogStatus <> REMOVED
              and concert.endDate >= :today
            order by concert.startDate, concert.id
            """)
    List<String> findUpcomingDetailPending(@Param("today") LocalDate today, Pageable pageable);

    // 상세 대기 중인 지난 공연. 최근에 끝난 것부터
    @Query("""
            select concert.kopisId from Concert concert
            where concert.detailFetchedAt is null
              and concert.catalogStatus <> REMOVED
              and concert.endDate >= :since
              and concert.endDate < :today
            order by concert.endDate desc, concert.id
            """)
    List<String> findPastDetailPending(@Param("since") LocalDate since, @Param("today") LocalDate today,
            Pageable pageable);

    // 공연명과 출연진만 읽어 매칭. 내린 공연은 기존 연결을 그대로 둠
    @Query("""
            select new io.github.haengguk.wavespace.dto.MatchableConcert(concert.id, concert.title, concert.castText)
            from Concert concert
            where concert.catalogStatus = ACTIVE
              and concert.endDate >= :since
            order by concert.id
            """)
    List<MatchableConcert> findMatchable(@Param("since") LocalDate since);
}
