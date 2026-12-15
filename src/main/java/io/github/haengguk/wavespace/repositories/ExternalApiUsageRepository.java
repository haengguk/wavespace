package io.github.haengguk.wavespace.repositories;

import io.github.haengguk.wavespace.models.ExternalApi;
import org.springframework.jdbc.core.namedparam.MapSqlParameterSource;
import org.springframework.jdbc.core.namedparam.NamedParameterJdbcTemplate;
import org.springframework.stereotype.Repository;

import java.sql.Date;
import java.time.LocalDate;
import java.util.List;

@Repository
public class ExternalApiUsageRepository {

    public record UsageDay(LocalDate day, long calls, long blocked) {
    }

    private final NamedParameterJdbcTemplate jdbc;

    public ExternalApiUsageRepository(NamedParameterJdbcTemplate jdbc) {
        this.jdbc = jdbc;
    }

    // 같은 날 행이 있으면 더함. 동시에 와도 행 잠금으로 순서대로 반영
    public void add(ExternalApi api, LocalDate day, int calls, int blocked) {
        jdbc.update("""
                INSERT INTO external_api_usage (day, provider, calls, blocked)
                VALUES (:day, :provider, :calls, :blocked)
                ON CONFLICT (day, provider) DO UPDATE
                SET calls = external_api_usage.calls + EXCLUDED.calls,
                    blocked = external_api_usage.blocked + EXCLUDED.blocked
                """, params(api, day).addValue("calls", calls).addValue("blocked", blocked));
    }

    public int callsOn(ExternalApi api, LocalDate day) {
        List<Integer> calls = jdbc.queryForList(
                "SELECT calls FROM external_api_usage WHERE provider = :provider AND day = :day",
                params(api, day), Integer.class);
        return calls.isEmpty() ? 0 : calls.get(0);
    }

    // 기록이 있는 날만, 오래된 날부터. 빈 날 채우기는 호출한 쪽에서
    public List<UsageDay> since(ExternalApi api, LocalDate from) {
        return jdbc.query("""
                SELECT day, calls, blocked FROM external_api_usage
                WHERE provider = :provider AND day >= :day
                ORDER BY day
                """, params(api, from), (rs, row) -> new UsageDay(rs.getObject("day", LocalDate.class),
                rs.getLong("calls"), rs.getLong("blocked")));
    }

    public int deleteBefore(LocalDate cutoff) {
        return jdbc.update("DELETE FROM external_api_usage WHERE day < :day",
                new MapSqlParameterSource("day", Date.valueOf(cutoff)));
    }

    private static MapSqlParameterSource params(ExternalApi api, LocalDate day) {
        return new MapSqlParameterSource()
                .addValue("provider", api.name())
                .addValue("day", Date.valueOf(day));
    }
}
