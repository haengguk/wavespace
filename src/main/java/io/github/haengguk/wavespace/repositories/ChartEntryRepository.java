package io.github.haengguk.wavespace.repositories;

import io.github.haengguk.wavespace.models.ChartEntry;
import io.github.haengguk.wavespace.models.ChartType;
import org.springframework.data.jpa.repository.EntityGraph;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.util.List;

public interface ChartEntryRepository extends JpaRepository<ChartEntry, Long> {

    // 곡 정보를 함께 읽어 항목마다 곡을 따로 조회하지 않는다.
    @EntityGraph(attributePaths = "song")
    List<ChartEntry> findByCountryAndChartTypeOrderByRankAsc(String country, ChartType chartType);

    @Modifying(flushAutomatically = true, clearAutomatically = true)
    @Query("delete from ChartEntry entry where entry.country = :country and entry.chartType = :chartType")
    void deleteByCountryAndChartType(@Param("country") String country, @Param("chartType") ChartType chartType);
}
