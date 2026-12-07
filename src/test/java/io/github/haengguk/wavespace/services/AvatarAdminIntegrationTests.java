package io.github.haengguk.wavespace.services;

import io.github.haengguk.wavespace.config.JwtUtil;
import io.github.haengguk.wavespace.media.MediaStorage;
import io.github.haengguk.wavespace.media.StoredObject;
import io.github.haengguk.wavespace.models.Job;
import io.github.haengguk.wavespace.models.JobTrigger;
import io.github.haengguk.wavespace.models.User;
import io.github.haengguk.wavespace.repositories.UserRepository;
import io.github.haengguk.wavespace.services.jobs.JobOutcome;
import io.github.haengguk.wavespace.services.jobs.JobOutcomes;
import io.github.haengguk.wavespace.services.jobs.JobRunRecorder;
import io.github.haengguk.wavespace.support.AuthTestClient;
import io.github.haengguk.wavespace.support.PostgreSqlIntegrationTest;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.HttpHeaders;
import org.springframework.http.MediaType;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.ResultActions;

import java.time.Duration;
import java.time.Instant;
import java.util.List;
import java.util.Map;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.timeout;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

// 관리자 사진 삭제와 고아 사진 정리. R2는 가짜 저장소로 대신하고 DB 제약(V40)은 실제 PostgreSQL에서 확인
@PostgreSqlIntegrationTest
class AvatarAdminIntegrationTests {

    private static final long ASYNC_WAIT_MS = 3000;

    @Autowired
    private MockMvc mockMvc;
    @Autowired
    private JdbcTemplate jdbc;
    @Autowired
    private JwtUtil jwtUtil;
    @Autowired
    private UserRepository userRepository;
    @Autowired
    private AvatarOrphanCleanupService cleanupService;
    @Autowired
    private JobRunRecorder recorder;

    @MockitoBean
    private MediaStorage mediaStorage;

    private User admin;

    @BeforeEach
    void setUp() {
        jdbc.update("DELETE FROM admin_audit_logs");
        admin = saveUser("boss", null);
        jdbc.update("UPDATE users SET role = 'ADMIN' WHERE id = ?", admin.getId());
    }

    @Test
    void 관리자는_사유와_함께_회원_사진을_지우고_관리_기록을_남긴다() throws Exception {
        String key = "avatars/%d/old.jpg".formatted(System.nanoTime());
        User target = saveUser("pic", key);

        removeAvatar(target, "부적절한 사진").andExpect(status().isNoContent());

        assertThat(avatarKeyOf(target)).isNull();
        verify(mediaStorage, timeout(ASYNC_WAIT_MS)).delete(key);
        Map<String, Object> log = jdbc.queryForMap(
                "SELECT action, note, subject_user_id, details->>'avatarKey' AS avatar_key FROM admin_audit_logs");
        assertThat(log.get("action")).isEqualTo("USER_AVATAR_REMOVE");
        assertThat(log.get("note")).isEqualTo("부적절한 사진");
        assertThat(((Number) log.get("subject_user_id")).longValue()).isEqualTo(target.getId());
        assertThat(log.get("avatar_key")).isEqualTo(key);

        // 관리 상세에도 사진이 사라진 상태로 보임
        mockMvc.perform(get("/api/admin/users/" + target.getId()).header(HttpHeaders.AUTHORIZATION, bearer(admin)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.avatarPath").doesNotExist());
    }

    @Test
    void 사진이_없거나_관리자_계정이면_지우지_않는다() throws Exception {
        User noPhoto = saveUser("nopic", null);
        removeAvatar(noPhoto, "확인").andExpect(status().isConflict())
                .andExpect(jsonPath("$.message").value("지울 프로필 사진이 없습니다."));

        User otherAdmin = saveUser("boss2", "avatars/%d/admin.jpg".formatted(System.nanoTime()));
        jdbc.update("UPDATE users SET role = 'ADMIN' WHERE id = ?", otherAdmin.getId());
        removeAvatar(otherAdmin, "확인").andExpect(status().isForbidden());

        removeAvatar(admin, "확인").andExpect(status().isBadRequest());

        assertThat(jdbc.queryForObject("SELECT COUNT(*) FROM admin_audit_logs", Long.class)).isZero();
        verify(mediaStorage, never()).delete(anyString());
    }

    @Test
    void 하루_넘게_어느_회원도_쓰지_않는_사진만_지운다() {
        long seq = System.nanoTime();
        String inUse = "avatars/%d/in-use.jpg".formatted(seq);
        String orphan = "avatars/%d/orphan.jpg".formatted(seq);
        String failing = "avatars/%d/failing.jpg".formatted(seq);
        String fresh = "avatars/%d/fresh.jpg".formatted(seq);
        saveUser("keep", inUse);
        Instant old = Instant.now().minus(Duration.ofDays(2));
        when(mediaStorage.list("avatars/")).thenReturn(List.of(
                new StoredObject(inUse, old),
                new StoredObject(orphan, old),
                new StoredObject(failing, old),
                new StoredObject(fresh, Instant.now().minus(Duration.ofHours(1)))));
        when(mediaStorage.delete(orphan)).thenReturn(true);
        when(mediaStorage.delete(failing)).thenReturn(false);

        AvatarOrphanCleanupService.Result result = cleanupService.cleanup();

        assertThat(result).isEqualTo(new AvatarOrphanCleanupService.Result(4, 2, 1, 1));
        verify(mediaStorage).delete(orphan);
        verify(mediaStorage).delete(failing);
        verify(mediaStorage, never()).delete(inUse);
        verify(mediaStorage, never()).delete(fresh);
    }

    @Test
    void 정리_결과는_작업_실행_기록에_남고_지우지_못한_사진이_있으면_부분_성공이다() {
        String failing = "avatars/%d/failing.jpg".formatted(System.nanoTime());
        when(mediaStorage.list("avatars/")).thenReturn(List.of(
                new StoredObject(failing, Instant.now().minus(Duration.ofDays(3)))));
        when(mediaStorage.delete(failing)).thenReturn(false);

        JobOutcome outcome = recorder.run(Job.AVATAR_ORPHAN_CLEANUP, JobTrigger.SCHEDULE, null,
                () -> JobOutcomes.avatarOrphans(cleanupService.cleanup()));

        Map<String, Object> run = jdbc.queryForMap(
                "SELECT status, summary FROM job_runs WHERE job = 'AVATAR_ORPHAN_CLEANUP' ORDER BY id DESC LIMIT 1");
        assertThat(run.get("status")).isEqualTo("PARTIAL");
        assertThat(run.get("summary")).isEqualTo(outcome.summary());
        assertThat(outcome.summary()).contains("1개는 지우지 못해 다음 실행에");
    }

    private User saveUser(String prefix, String avatarKey) {
        User user = new User(AuthTestClient.uniqueUsername(prefix), "encoded");
        user.replaceAvatarKey(avatarKey);
        return userRepository.save(user);
    }

    private ResultActions removeAvatar(User target, String reason) throws Exception {
        return mockMvc.perform(post("/api/admin/users/" + target.getId() + "/avatar/remove")
                .header(HttpHeaders.AUTHORIZATION, bearer(admin))
                .contentType(MediaType.APPLICATION_JSON)
                .content("{\"reason\":\"" + reason + "\"}"));
    }

    private String bearer(User user) {
        return "Bearer " + jwtUtil.createJwtToken(user.getId());
    }

    private String avatarKeyOf(User user) {
        return userRepository.findById(user.getId()).orElseThrow().getAvatarKey();
    }
}
