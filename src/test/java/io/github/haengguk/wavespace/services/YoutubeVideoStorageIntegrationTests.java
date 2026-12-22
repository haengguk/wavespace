package io.github.haengguk.wavespace.services;

import io.github.haengguk.wavespace.config.ClockConfig;
import io.github.haengguk.wavespace.exceptions.BusinessException;
import io.github.haengguk.wavespace.repositories.YoutubeVideoRepository;
import io.github.haengguk.wavespace.support.PostgreSqlIntegrationTest;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.web.client.MockRestServiceServer;
import org.springframework.test.web.client.ResponseCreator;
import org.springframework.web.client.RestClient;

import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.time.LocalDateTime;
import java.util.List;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.hamcrest.Matchers.containsString;
import static org.springframework.test.web.client.ExpectedCount.once;
import static org.springframework.test.web.client.match.MockRestRequestMatchers.requestTo;
import static org.springframework.test.web.client.response.MockRestResponseCreators.withStatus;
import static org.springframework.test.web.client.response.MockRestResponseCreators.withSuccess;

// 영상 검색 결과를 DB에 두고 보관 기한(찾은 영상 29일, 없던 곡 7일) 안에는 다시 검색하지 않는지 확인
@PostgreSqlIntegrationTest
class YoutubeVideoStorageIntegrationTests {

    private static final Instant NOW = Instant.parse("2026-12-23T03:00:00Z");
    private static final String QUERY = "Oasis Wonderwall official audio";

    @Autowired
    private YoutubeVideoRepository videoRepository;
    @Autowired
    private JdbcTemplate jdbcTemplate;

    private final RestClient.Builder builder = RestClient.builder();
    private MockRestServiceServer server;

    @BeforeEach
    void setUp() {
        jdbcTemplate.update("DELETE FROM youtube_videos");
        server = MockRestServiceServer.bindTo(builder).build();
    }

    @AfterEach
    void tearDown() {
        jdbcTemplate.update("DELETE FROM youtube_videos");
    }

    @Test
    void 찾은_영상은_저장해서_서버를_다시_켜도_다시_검색하지_않는다() {
        respond(found("abc123"));

        assertThat(serviceAfter(Duration.ZERO).searchVideoId(QUERY)).isEqualTo("abc123");
        // 새로 만든 서비스는 다시 켠 서버와 같은 상태. 대소문자와 앞뒤 공백은 같은 검색으로 취급
        assertThat(serviceAfter(Duration.ofDays(28)).searchVideoId(" oasis wonderwall OFFICIAL audio "))
                .isEqualTo("abc123");

        server.verify();
        assertThat(storedQueries()).containsExactly("oasis wonderwall official audio");
    }

    @Test
    void 찾은_지_29일이_지나면_다시_검색해_새_결과로_바꾼다() {
        respond(found("old"), found("new"));

        assertThat(serviceAfter(Duration.ZERO).searchVideoId(QUERY)).isEqualTo("old");
        assertThat(serviceAfter(Duration.ofDays(29)).searchVideoId(QUERY)).isEqualTo("new");
        assertThat(serviceAfter(Duration.ofDays(30)).searchVideoId(QUERY)).isEqualTo("new");

        server.verify();
        assertThat(storedQueries()).hasSize(1);
    }

    @Test
    void 영상이_없던_곡은_7일_뒤에_다시_검색한다() {
        respond(withSuccess("{\"items\":[]}", MediaType.APPLICATION_JSON), found("late"));

        assertThat(serviceAfter(Duration.ZERO).searchVideoId(QUERY)).isNull();
        assertThat(serviceAfter(Duration.ofDays(6)).searchVideoId(QUERY)).isNull();
        assertThat(serviceAfter(Duration.ofDays(7)).searchVideoId(QUERY)).isEqualTo("late");

        server.verify();
    }

    @Test
    void 검색에_실패하면_저장하지_않고_다음에_다시_검색한다() {
        respond(withStatus(HttpStatus.FORBIDDEN), found("abc123"));
        YoutubeService service = serviceAfter(Duration.ZERO);

        assertThatThrownBy(() -> service.searchVideoId(QUERY)).isInstanceOf(BusinessException.class);
        assertThat(storedQueries()).isEmpty();
        assertThat(service.searchVideoId(QUERY)).isEqualTo("abc123");

        server.verify();
    }

    @Test
    void 저장할_수_없이_긴_제목은_저장하지_않고_검색만_한다() {
        respond(found("abc123"));

        assertThat(serviceAfter(Duration.ZERO).searchVideoId("a".repeat(301))).isEqualTo("abc123");

        assertThat(storedQueries()).isEmpty();
    }

    @Test
    void 정리하면_29일이_지난_결과만_지운다() {
        videoRepository.save("expired", "a", serviceNow().minusDays(29).minusSeconds(1));
        videoRepository.save("fresh", "b", serviceNow().minusDays(28));
        videoRepository.save("missing", null, serviceNow().minusDays(30));

        assertThat(serviceAfter(Duration.ZERO).purgeExpired()).isEqualTo(2);
        assertThat(storedQueries()).containsExactly("fresh");
    }

    private YoutubeService serviceAfter(Duration elapsed) {
        return new YoutubeService(builder.clone(), videoRepository,
                Clock.fixed(NOW.plus(elapsed), ClockConfig.SERVICE_ZONE), "test-key");
    }

    private LocalDateTime serviceNow() {
        return LocalDateTime.ofInstant(NOW, ClockConfig.SERVICE_ZONE);
    }

    private void respond(ResponseCreator... responses) {
        for (ResponseCreator response : responses) {
            server.expect(once(), requestTo(containsString("/search"))).andRespond(response);
        }
    }

    private static ResponseCreator found(String videoId) {
        return withSuccess("{\"items\":[{\"id\":{\"videoId\":\"" + videoId + "\"}}]}", MediaType.APPLICATION_JSON);
    }

    private List<String> storedQueries() {
        return jdbcTemplate.queryForList("SELECT query FROM youtube_videos ORDER BY query", String.class);
    }
}
