package io.github.haengguk.wavespace.services;

import io.github.haengguk.wavespace.config.CacheConfig;
import io.github.haengguk.wavespace.config.ClockConfig;
import io.github.haengguk.wavespace.config.JwtUtil;
import io.github.haengguk.wavespace.dto.AdminArtistCoverageResponseDto.Coverage;
import io.github.haengguk.wavespace.dto.AdminArtistCoverageResponseDto.Meta;
import io.github.haengguk.wavespace.dto.AdminArtistCoverageResponseDto.ShownPhoto;
import io.github.haengguk.wavespace.repositories.AdminArtistCoverageRepository;
import io.github.haengguk.wavespace.repositories.AdminArtistCoverageRepository.Counts;
import io.github.haengguk.wavespace.support.PostgreSqlIntegrationTest;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.TestConfiguration;
import org.springframework.cache.CacheManager;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Import;
import org.springframework.context.annotation.Primary;
import org.springframework.http.HttpHeaders;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.web.servlet.MockMvc;

import java.time.Clock;
import java.time.LocalDateTime;
import java.time.ZonedDateTime;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

// 고정 시계용 설정을 따로 들여와 자기 컨텍스트(와 빈 PostgreSQL)에서 실행. 다른 테스트의 아티스트가 집계에 섞이지 않음
@PostgreSqlIntegrationTest
@Import(AdminArtistCoverageIntegrationTests.FixedClockConfiguration.class)
class AdminArtistCoverageIntegrationTests {

    static final LocalDateTime NOW = LocalDateTime.of(2026, 12, 16, 14, 20);

    @TestConfiguration(proxyBeanMethods = false)
    static class FixedClockConfiguration {
        @Bean
        @Primary
        Clock fixedClock() {
            return Clock.fixed(ZonedDateTime.of(NOW, ClockConfig.SERVICE_ZONE).toInstant(), ClockConfig.SERVICE_ZONE);
        }
    }

    @Autowired
    private JdbcTemplate jdbc;
    @Autowired
    private MockMvc mockMvc;
    @Autowired
    private JwtUtil jwtUtil;
    @Autowired
    private CacheManager cacheManager;
    @Autowired
    private AdminArtistCoverageRepository repository;

    @BeforeEach
    void setUp() {
        cacheManager.getCache(CacheConfig.ADMIN_STATS).clear();
        if (jdbc.queryForObject("SELECT COUNT(*) FROM artists", Long.class) > 0) {
            return;
        }
        // a1: 관리자가 고른 사진, Fanart도 있음. 나머지 메타 모두 있음
        long a1 = artist("cover-1", "FOUND", "Manual.jpg", "MANUAL");
        jdbc.update("""
                UPDATE artists SET banner_status = 'FOUND', banner_file = 'Banner.jpg', banner_source = 'WIKIMEDIA',
                       musicbrainz_id = '11111111-1111-1111-1111-111111111111', mbid_source = 'WIKIDATA',
                       mbid_checked_at = ?, fanart_status = 'FOUND', fanart_thumb_url = 'https://fanart/1.jpg',
                       similar_status = 'FOUND', info_status = 'FOUND'
                WHERE id = ?
                """, NOW, a1);
        // a2: 위키미디어 사진과 Fanart가 모두 있음. Fanart를 쓰면 Fanart, 안 쓰면 위키미디어가 보임. MBID는 확인했지만 없음
        long a2 = artist("cover-2", "FOUND", "Auto.jpg", "WIKIMEDIA");
        jdbc.update("""
                UPDATE artists SET banner_status = 'NONE', mbid_checked_at = ?, fanart_status = 'FOUND',
                       fanart_thumb_url = 'https://fanart/2.jpg', similar_status = 'NONE', info_status = 'NONE'
                WHERE id = ?
                """, NOW, a2);
        // a3: 사진을 찾았다고 남았지만 파일이 비어 쓸 수 없음. Fanart만 아직 확인 전
        long a3 = artist("cover-3", "FOUND", null, null);
        jdbc.update("""
                UPDATE artists SET banner_status = 'NONE', mbid_checked_at = ?, similar_status = 'NONE',
                       info_status = 'NONE'
                WHERE id = ?
                """, NOW, a3);
        // a4: 아무것도 확인 전
        artist("cover-4", "PENDING", null, null);
    }

    @Test
    void 메타마다_있음_없음_확인_전으로_나누고_보이는_사진_출처는_화면과_같은_순서로_고른다() {
        Counts withFanart = repository.counts(true);
        assertThat(withFanart.artists()).isEqualTo(4);
        assertThat(withFanart.coverage()).containsExactly(
                new Coverage(Meta.PHOTO, 2, 1, 1),
                new Coverage(Meta.BANNER, 1, 2, 1),
                new Coverage(Meta.MBID, 1, 2, 1),
                new Coverage(Meta.FANART, 2, 0, 2),
                new Coverage(Meta.SIMILAR, 1, 2, 1),
                new Coverage(Meta.INFO, 1, 2, 1));
        assertThat(withFanart.shownPhoto()).isEqualTo(new ShownPhoto(1, 1, 0, 2));
        // a3(Fanart 확인 전)과 a4
        assertThat(withFanart.waiting()).isEqualTo(2);

        // Fanart를 쓰지 않으면 a2는 위키미디어 사진이 보이고, Fanart 확인 전은 대기에서 빠짐
        Counts withoutFanart = repository.counts(false);
        assertThat(withoutFanart.shownPhoto()).isEqualTo(new ShownPhoto(1, 0, 1, 2));
        assertThat(withoutFanart.waiting()).isEqualTo(1);
    }

    @Test
    void 관리자만_보유율을_볼_수_있다() throws Exception {
        long admin = user("cover-admin");
        jdbc.update("UPDATE users SET role = 'ADMIN' WHERE id = ?", admin);
        long member = user("cover-member");

        mockMvc.perform(get("/api/admin/artists/coverage")
                        .header(HttpHeaders.AUTHORIZATION, "Bearer " + jwtUtil.createJwtToken(admin)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.artists").value(4))
                .andExpect(jsonPath("$.coverage.length()").value(6))
                .andExpect(jsonPath("$.coverage[0].meta").value("PHOTO"))
                .andExpect(jsonPath("$.shownPhoto.manual").value(1))
                .andExpect(jsonPath("$.waiting").isNumber());
        mockMvc.perform(get("/api/admin/artists/coverage")
                        .header(HttpHeaders.AUTHORIZATION, "Bearer " + jwtUtil.createJwtToken(member)))
                .andExpect(status().isForbidden());
    }

    private long artist(String name, String imageStatus, String imageFile, String imageSource) {
        long itunesId = jdbc.queryForObject("SELECT COUNT(*) FROM artists", Long.class) + 7_000_001;
        jdbc.update("INSERT INTO artists (itunes_artist_id, name, image_status, image_file, image_source) "
                + "VALUES (?, ?, ?, ?, ?)", itunesId, name, imageStatus, imageFile, imageSource);
        return jdbc.queryForObject("SELECT id FROM artists WHERE itunes_artist_id = ?", Long.class, itunesId);
    }

    private long user(String username) {
        Long existing = jdbc.query("SELECT id FROM users WHERE username = ?",
                rs -> rs.next() ? rs.getLong(1) : null, username);
        if (existing != null) {
            return existing;
        }
        jdbc.update("INSERT INTO users (username, password, created_at, signup_method) VALUES (?, 'x', ?, 'PASSWORD')",
                username, NOW.minusDays(10));
        return jdbc.queryForObject("SELECT id FROM users WHERE username = ?", Long.class, username);
    }
}
