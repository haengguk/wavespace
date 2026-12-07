package io.github.haengguk.wavespace.support;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import jakarta.servlet.http.Cookie;
import org.springframework.http.HttpHeaders;
import org.springframework.http.MediaType;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.MvcResult;
import org.springframework.test.web.servlet.ResultActions;
import org.springframework.test.web.servlet.request.MockHttpServletRequestBuilder;

import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.util.HexFormat;
import java.util.Map;
import java.util.concurrent.atomic.AtomicInteger;
import java.util.concurrent.atomic.AtomicLong;

import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

// 횟수 제한은 IP별로 세므로 요청마다 다른 IP를 흉내 내는 헤더(테스트 설정의 client-ip-header)를 함께 보냄
public class AuthTestClient {

    public static final String ORIGIN = "http://localhost:5173";
    public static final String PASSWORD = "test-password-1";
    public static final String IP_HEADER = "X-Test-Client-Ip";
    public static final String REFRESH_COOKIE = "wavespace_rt";

    private static final AtomicInteger IP_SEQUENCE = new AtomicInteger(1);
    private static final AtomicLong NAME_SEQUENCE = new AtomicLong(System.currentTimeMillis() % 1_000_000_000L);

    private final MockMvc mockMvc;
    private final ObjectMapper objectMapper;

    public AuthTestClient(MockMvc mockMvc, ObjectMapper objectMapper) {
        this.mockMvc = mockMvc;
        this.objectMapper = objectMapper;
    }

    public static String uniqueIp() {
        int n = IP_SEQUENCE.getAndIncrement();
        return "10." + ((n >> 16) & 255) + "." + ((n >> 8) & 255) + "." + (n & 255);
    }

    // 아이디 규칙(최대 20자)을 지키는 고유 이름
    public static String uniqueUsername(String prefix) {
        return prefix + "_" + NAME_SEQUENCE.incrementAndGet();
    }

    public static String sha256(String raw) throws Exception {
        return HexFormat.of().formatHex(MessageDigest.getInstance("SHA-256").digest(raw.getBytes(StandardCharsets.UTF_8)));
    }

    // 가입마다 겹치지 않는 이메일(사용자 이름에 한글이 있어도 쓸 수 있도록 별도 순번 사용)
    public static String uniqueEmail() {
        return "user" + NAME_SEQUENCE.incrementAndGet() + "@mail.test";
    }

    public static Map<String, Boolean> allAgreements() {
        return Map.of("terms", true, "privacy", true, "age14", true);
    }

    public ResultActions signup(String username, String password, String ip) throws Exception {
        return signup(username, password, uniqueEmail(), ip);
    }

    public ResultActions signup(String username, String password, String email, String ip) throws Exception {
        return signup(Map.of("username", username, "password", password, "email", email,
                "agreements", allAgreements()), ip);
    }

    public ResultActions signup(Map<String, Object> body, String ip) throws Exception {
        return mockMvc.perform(post("/api/auth/signup")
                .header(IP_HEADER, ip)
                .contentType(MediaType.APPLICATION_JSON)
                .content(objectMapper.writeValueAsString(body)));
    }

    public String signUpUser(String prefix) throws Exception {
        String username = uniqueUsername(prefix);
        signup(username, PASSWORD, uniqueIp()).andExpect(status().isCreated());
        return username;
    }

    public ResultActions login(String username, String password, String ip) throws Exception {
        return mockMvc.perform(post("/api/auth/login")
                .header(IP_HEADER, ip)
                .header(HttpHeaders.USER_AGENT, "AuthTestClient/1.0")
                .contentType(MediaType.APPLICATION_JSON)
                .content(credentials(username, password)));
    }

    public Session signUpAndLogin(String prefix) throws Exception {
        return login(signUpUser(prefix));
    }

    public Session login(String username) throws Exception {
        MvcResult result = login(username, PASSWORD, uniqueIp()).andExpect(status().isOk()).andReturn();
        JsonNode body = objectMapper.readTree(result.getResponse().getContentAsString());
        Cookie cookie = result.getResponse().getCookie(REFRESH_COOKIE);
        return new Session(username, body.get("accessToken").asText(), cookie == null ? null : cookie.getValue(), body);
    }

    public ResultActions refresh(String refreshToken, String origin, String ip) throws Exception {
        return mockMvc.perform(withCookie(post("/api/auth/refresh"), refreshToken, origin, ip));
    }

    public ResultActions logout(String refreshToken, String origin, String ip) throws Exception {
        return mockMvc.perform(withCookie(post("/api/auth/logout"), refreshToken, origin, ip));
    }

    public Session refreshSession(String refreshToken) throws Exception {
        MvcResult result = refresh(refreshToken, ORIGIN, uniqueIp()).andExpect(status().isOk()).andReturn();
        JsonNode body = objectMapper.readTree(result.getResponse().getContentAsString());
        Cookie cookie = result.getResponse().getCookie(REFRESH_COOKIE);
        return new Session(null, body.get("accessToken").asText(), cookie == null ? null : cookie.getValue(), body);
    }

    private MockHttpServletRequestBuilder withCookie(MockHttpServletRequestBuilder builder, String refreshToken,
            String origin, String ip) {
        builder.header(IP_HEADER, ip);
        if (origin != null) {
            builder.header(HttpHeaders.ORIGIN, origin);
        }
        if (refreshToken != null) {
            builder.cookie(new Cookie(REFRESH_COOKIE, refreshToken));
        }
        return builder;
    }

    private String credentials(String username, String password) throws Exception {
        return objectMapper.writeValueAsString(Map.of("username", username, "password", password));
    }

    public record Session(String username, String accessToken, String refreshToken, JsonNode body) {
    }
}
