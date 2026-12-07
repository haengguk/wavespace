package io.github.haengguk.wavespace.controllers;

import io.github.haengguk.wavespace.config.JwtUtil;
import io.github.haengguk.wavespace.models.User;
import io.github.haengguk.wavespace.repositories.UserRepository;
import io.github.haengguk.wavespace.services.MusicSearchService;
import io.github.haengguk.wavespace.support.ItunesLookupStub;
import io.github.haengguk.wavespace.support.PostgreSqlIntegrationTest;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.ValueSource;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.MediaType;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.ResultActions;
import org.springframework.test.web.servlet.request.MockHttpServletRequestBuilder;

import java.util.concurrent.atomic.AtomicLong;

import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@PostgreSqlIntegrationTest
class ReviewRatingValidationApiIntegrationTests {

    private static final AtomicLong SEQUENCE = new AtomicLong(System.nanoTime());

    @Autowired
    private MockMvc mockMvc;
    @Autowired
    private ObjectMapper objectMapper;
    @Autowired
    private JwtUtil jwtUtil;
    @Autowired
    private UserRepository userRepository;
    @MockitoBean
    private MusicSearchService musicSearchService;

    private String token;

    @BeforeEach
    void setUp() {
        ItunesLookupStub.stubAnyTrack(musicSearchService);
        User author = userRepository.save(new User("rating-valid-" + SEQUENCE.incrementAndGet(), "encoded"));
        token = jwtUtil.createJwtToken(author.getId());
    }

    @Test
    void 경계값_0_5와_5_0은_통과하고_5점_척도_숫자로_돌려준다() throws Exception {
        create("0.5").andExpect(status().isCreated()).andExpect(jsonPath("$.rating").value(0.5));
        create("5.0").andExpect(status().isCreated()).andExpect(jsonPath("$.rating").value(5.0));
        create("5").andExpect(status().isCreated()).andExpect(jsonPath("$.rating").value(5.0));
    }

    @ParameterizedTest
    @ValueSource(strings = {"0", "5.5", "6", "-1", "3.3", "0.25", "4.75", "\"abc\"", "null"})
    void 범위_밖이거나_0_5_단위가_아닌_별점은_400이다(String rating) throws Exception {
        create(rating)
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.code").value("BAD_REQUEST"));
    }

    @Test
    void 별점이_없으면_400이다() throws Exception {
        authorized(post("/api/reviews"), """
                {"itunesTrackId":%d,"comment":"감상"}
                """.formatted(SEQUENCE.incrementAndGet()))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.code").value("BAD_REQUEST"));
    }

    @Test
    void 수정도_같은_규칙으로_검증한다() throws Exception {
        JsonNode created = objectMapper.readTree(create("3.5").andExpect(status().isCreated())
                .andReturn().getResponse().getContentAsString());
        String url = "/api/reviews/" + created.get("id").asLong();

        authorized(put(url), "{\"rating\":0.5,\"comment\":\"낮춤\"}")
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.rating").value(0.5));
        for (String invalid : new String[] {"0", "5.5", "3.3", "null"}) {
            authorized(put(url), "{\"rating\":" + invalid + ",\"comment\":\"x\"}")
                    .andExpect(status().isBadRequest())
                    .andExpect(jsonPath("$.code").value("BAD_REQUEST"));
        }
        authorized(put(url), "{\"comment\":\"x\"}").andExpect(status().isBadRequest());
    }

    private ResultActions create(String rating) throws Exception {
        return authorized(post("/api/reviews"), """
                {"itunesTrackId":%d,"title":"Test Song","artist":"Test Artist","rating":%s,"comment":"감상"}
                """.formatted(SEQUENCE.incrementAndGet(), rating));
    }

    private ResultActions authorized(MockHttpServletRequestBuilder request, String body) throws Exception {
        return mockMvc.perform(request
                .header("Authorization", "Bearer " + token)
                .contentType(MediaType.APPLICATION_JSON)
                .content(body));
    }
}
