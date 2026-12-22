package io.github.haengguk.wavespace.services;

import io.github.haengguk.wavespace.config.ClockConfig;
import io.github.haengguk.wavespace.controllers.MusicController;
import io.github.haengguk.wavespace.exceptions.BusinessException;
import io.github.haengguk.wavespace.exceptions.GlobalExceptionHandler;
import io.github.haengguk.wavespace.repositories.YoutubeVideoRepository;
import io.github.haengguk.wavespace.security.ClientIpResolver;
import io.github.haengguk.wavespace.security.RateLimiter;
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
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.ResultActions;
import org.springframework.test.web.servlet.setup.MockMvcBuilders;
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
import static org.springframework.test.web.client.ExpectedCount.times;
import static org.springframework.test.web.client.match.MockRestRequestMatchers.requestTo;
import static org.springframework.test.web.client.response.MockRestResponseCreators.withStatus;
import static org.springframework.test.web.client.response.MockRestResponseCreators.withSuccess;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.header;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

// 영상 검색 결과를 DB에 두고 보관 기한(찾은 영상 29일, 없던 곡 7일) 안에는 다시 검색하지 않는지,
// 새로 검색할 때만 IP별 한도에 세는지 확인
@PostgreSqlIntegrationTest
class YoutubeVideoStorageIntegrationTests {

    private static final Instant NOW = Instant.parse("2026-12-23T03:00:00Z");
    private static final String QUERY = "Oasis Wonderwall official audio";
    private static final String IP = "203.0.113.1";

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

        assertThat(serviceAfter(Duration.ZERO).searchVideoId(QUERY, IP)).isEqualTo("abc123");
        // 새로 만든 서비스는 다시 켠 서버와 같은 상태. 대소문자와 앞뒤 공백은 같은 검색으로 취급
        assertThat(serviceAfter(Duration.ofDays(28)).searchVideoId(" oasis wonderwall OFFICIAL audio ", IP))
                .isEqualTo("abc123");

        server.verify();
        assertThat(storedQueries()).containsExactly("oasis wonderwall official audio");
    }

    @Test
    void 찾은_지_29일이_지나면_다시_검색해_새_결과로_바꾼다() {
        respond(found("old"), found("new"));

        assertThat(serviceAfter(Duration.ZERO).searchVideoId(QUERY, IP)).isEqualTo("old");
        assertThat(serviceAfter(Duration.ofDays(29)).searchVideoId(QUERY, IP)).isEqualTo("new");
        assertThat(serviceAfter(Duration.ofDays(30)).searchVideoId(QUERY, IP)).isEqualTo("new");

        server.verify();
        assertThat(storedQueries()).hasSize(1);
    }

    @Test
    void 영상이_없던_곡은_7일_뒤에_다시_검색한다() {
        respond(withSuccess("{\"items\":[]}", MediaType.APPLICATION_JSON), found("late"));

        assertThat(serviceAfter(Duration.ZERO).searchVideoId(QUERY, IP)).isNull();
        assertThat(serviceAfter(Duration.ofDays(6)).searchVideoId(QUERY, IP)).isNull();
        assertThat(serviceAfter(Duration.ofDays(7)).searchVideoId(QUERY, IP)).isEqualTo("late");

        server.verify();
    }

    @Test
    void 검색에_실패하면_저장하지_않고_다음에_다시_검색한다() {
        respond(withStatus(HttpStatus.FORBIDDEN), found("abc123"));
        YoutubeService service = serviceAfter(Duration.ZERO);

        assertThatThrownBy(() -> service.searchVideoId(QUERY, IP)).isInstanceOf(BusinessException.class);
        assertThat(storedQueries()).isEmpty();
        assertThat(service.searchVideoId(QUERY, IP)).isEqualTo("abc123");

        server.verify();
    }

    @Test
    void 저장할_수_없이_긴_제목은_저장하지_않고_검색만_한다() {
        respond(found("abc123"));

        assertThat(serviceAfter(Duration.ZERO).searchVideoId("a".repeat(301), IP)).isEqualTo("abc123");

        assertThat(storedQueries()).isEmpty();
    }

    @Test
    void 새_검색은_IP마다_하루_20번까지고_저장된_영상은_한도를_넘어도_나온다() throws Exception {
        // 앞의 사람 20번과 다른 사람 1번. 막힌 요청은 YouTube를 부르지 않음
        server.expect(times(21), requestTo(containsString("/search"))).andRespond(found("abc123"));
        MockMvc mockMvc = MockMvcBuilders
                .standaloneSetup(new MusicController(null, serviceAfter(Duration.ZERO),
                        new ClientIpResolver("CF-Connecting-IP")))
                .setControllerAdvice(new GlobalExceptionHandler())
                .build();
        for (int song = 1; song <= 20; song++) {
            search(mockMvc, "song " + song, IP).andExpect(status().isOk());
        }

        search(mockMvc, "song 21", IP)
                .andExpect(status().isTooManyRequests())
                .andExpect(header().exists("Retry-After"))
                .andExpect(jsonPath("$.code").value("TOO_MANY_REQUESTS"));
        assertThat(storedQueries()).hasSize(20).doesNotContain("song 21");

        search(mockMvc, "song 1", IP).andExpect(status().isOk()).andExpect(jsonPath("$.videoId").value("abc123"));
        search(mockMvc, "song 21", "203.0.113.2").andExpect(status().isOk());
        server.verify();
    }

    @Test
    void 저장된_영상을_여러_번_열어도_새_검색_횟수는_줄지_않는다() {
        server.expect(times(20), requestTo(containsString("/search"))).andRespond(found("abc123"));
        YoutubeService service = serviceAfter(Duration.ZERO);

        for (int visit = 0; visit < 30; visit++) {
            assertThat(service.searchVideoId(QUERY, IP)).isEqualTo("abc123");
        }
        for (int song = 2; song <= 20; song++) {
            assertThat(service.searchVideoId("song " + song, IP)).isEqualTo("abc123");
        }

        server.verify();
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
        return new YoutubeService(builder.clone(), videoRepository, new RateLimiter(),
                Clock.fixed(NOW.plus(elapsed), ClockConfig.SERVICE_ZONE), "test-key");
    }

    private LocalDateTime serviceNow() {
        return LocalDateTime.ofInstant(NOW, ClockConfig.SERVICE_ZONE);
    }

    private static ResultActions search(MockMvc mockMvc, String term, String ip) throws Exception {
        return mockMvc.perform(get("/api/music/youtube-video").param("term", term).header("CF-Connecting-IP", ip));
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
