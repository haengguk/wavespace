package io.github.haengguk.wavespace.services;

import com.fasterxml.jackson.databind.ObjectMapper;
import io.github.haengguk.wavespace.models.SignupMethod;
import io.github.haengguk.wavespace.models.SocialProvider;
import io.github.haengguk.wavespace.models.User;
import io.github.haengguk.wavespace.repositories.UserDailyVisitRepository;
import io.github.haengguk.wavespace.repositories.UserRepository;
import io.github.haengguk.wavespace.support.AuthTestClient;
import io.github.haengguk.wavespace.support.AuthTestClient.Session;
import io.github.haengguk.wavespace.support.PostgreSqlIntegrationTest;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.Timeout;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.support.TransactionTemplate;

import java.time.Clock;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.util.ArrayList;
import java.util.List;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.Future;
import java.util.concurrent.TimeUnit;
import java.util.concurrent.TimeoutException;

import static io.github.haengguk.wavespace.support.AuthTestClient.ORIGIN;
import static io.github.haengguk.wavespace.support.AuthTestClient.uniqueIp;
import static io.github.haengguk.wavespace.support.AuthTestClient.uniqueUsername;
import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatCode;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.when;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@PostgreSqlIntegrationTest
class VisitRecorderIntegrationTests {

    @Autowired
    private MockMvc mockMvc;
    @Autowired
    private ObjectMapper objectMapper;
    @Autowired
    private JdbcTemplate jdbcTemplate;
    @Autowired
    private UserRepository userRepository;
    @Autowired
    private RefreshTokenService refreshTokenService;
    @Autowired
    private VisitRecorder visitRecorder;
    @Autowired
    private StatsRetentionJob statsRetentionJob;
    @Autowired
    private TransactionTemplate transactionTemplate;
    @Autowired
    private Clock clock;
    @Autowired
    private UserDailyVisitRepository visitRepository;
    @Autowired
    private PlatformTransactionManager transactionManager;

    private AuthTestClient client;
    private final List<Long> createdUserIds = new ArrayList<>();

    @BeforeEach
    void setUp() {
        client = new AuthTestClient(mockMvc, objectMapper);
    }

    // 다른 테스트가 사용자 테이블을 비울 수 있도록 사용자를 참조하는 행 정리
    @AfterEach
    void tearDown() {
        jdbcTemplate.update("DELETE FROM refresh_tokens");
        jdbcTemplate.update("DELETE FROM email_tokens");
        jdbcTemplate.update("DELETE FROM user_daily_visits");
        for (Long id : createdUserIds) {
            jdbcTemplate.update("DELETE FROM users WHERE id = ?", id);
        }
    }

    @Test
    void 비밀번호_가입은_가입_시각과_경로를_남기고_로그인과_갱신은_그날_한_줄만_기록한다() throws Exception {
        LocalDateTime before = LocalDateTime.now().minusSeconds(1);
        Session session = client.signUpAndLogin("visit");
        User user = userRepository.findByUsername(session.username()).orElseThrow();

        assertThat(user.getSignupMethod()).isEqualTo(SignupMethod.PASSWORD);
        assertThat(user.getCreatedAt()).isAfter(before).isBeforeOrEqualTo(LocalDateTime.now());
        assertThat(visitDates(user.getId())).containsExactly(LocalDate.now(clock));

        Session refreshed = client.refreshSession(session.refreshToken());
        client.refresh(refreshed.refreshToken(), ORIGIN, uniqueIp()).andExpect(status().isOk());
        client.login(session.username());
        assertThat(visitDates(user.getId())).containsExactly(LocalDate.now(clock));
    }

    @Test
    void 비밀번호_가입은_로그인_전에도_가입한_날을_방문으로_남긴다() throws Exception {
        String username = client.signUpUser("vs");
        Long userId = userRepository.findByUsername(username).orElseThrow().getId();

        assertThat(visitDates(userId)).containsExactly(LocalDate.now(clock));
    }

    @Test
    void 기억이_지워져도_같은_날_두_번째_기록은_무시된다() {
        User user = saveUser(new User(uniqueUsername("visit-twice"), "encoded"));

        // 서버 재시작과 같은 조건. 메모리 기억이 빈 새 인스턴스가 다시 써도 충돌 무시
        new VisitRecorder(visitRepository, transactionManager, clock).record(user.getId());
        new VisitRecorder(visitRepository, transactionManager, clock).record(user.getId());

        assertThat(visitDates(user.getId())).containsExactly(LocalDate.now(clock));
    }

    // 회원 생성과 세션 발급이 한 트랜잭션이어도 커밋 뒤에 쓰므로 막 만든 회원 행을 기다리는 교착 없음
    @Test
    @Timeout(20)
    void 같은_트랜잭션에서_만든_회원도_커밋_뒤에_방문이_기록된다() {
        Long userId = transactionTemplate.execute(status -> {
            User user = userRepository.saveAndFlush(User.socialSignup(uniqueUsername("visit-tx"),
                    SocialProvider.KAKAO));
            refreshTokenService.issue(user.getId(), "test-agent");
            return user.getId();
        });
        createdUserIds.add(userId);

        assertThat(userRepository.findById(userId).orElseThrow().getSignupMethod()).isEqualTo(SignupMethod.KAKAO);
        assertThat(visitDates(userId)).containsExactly(LocalDate.now(clock));
    }

    @Test
    void 롤백된_로그인은_방문을_남기지_않는다() {
        User user = saveUser(new User(uniqueUsername("visit-rollback"), "encoded"));

        transactionTemplate.executeWithoutResult(status -> {
            refreshTokenService.issue(user.getId(), "test-agent");
            status.setRollbackOnly();
        });

        assertThat(visitDates(user.getId())).isEmpty();
    }

    @Test
    void 방문_기록이_실패해도_예외를_던지지_않는다() {
        UserDailyVisitRepository failing = mock(UserDailyVisitRepository.class);
        when(failing.insertIfAbsent(any(), any())).thenThrow(new DataIntegrityViolationException("방문 기록 실패"));

        assertThatCode(() -> new VisitRecorder(failing, transactionManager, clock).record(1L))
                .doesNotThrowAnyException();
    }

    @Test
    void 없는_회원과_탈퇴한_회원의_방문은_기록되지_않는다() {
        User withdrawn = saveUser(new User(uniqueUsername("visit-left"), "encoded"));
        withdrawn.withdraw("unusable");
        userRepository.save(withdrawn);

        visitRecorder.record(withdrawn.getId());
        visitRecorder.record(Long.MAX_VALUE);

        assertThat(visitDates(withdrawn.getId())).isEmpty();
        assertThat(visitDates(Long.MAX_VALUE)).isEmpty();
    }

    // 탈퇴가 회원 행을 잠근 동안 들어온 방문은 탈퇴가 끝날 때까지 기다렸다가 버려짐
    @Test
    @Timeout(20)
    void 탈퇴와_겹친_방문은_탈퇴한_뒤에_남지_않는다() throws Exception {
        User user = saveUser(new User(uniqueUsername("visit-race"), "encoded"));
        ExecutorService executor = Executors.newSingleThreadExecutor();
        try {
            Future<?> visit = transactionTemplate.execute(status -> {
                User locked = userRepository.findByIdForUpdate(user.getId()).orElseThrow();
                visitRepository.deleteAllByUserId(user.getId());
                Future<?> pending = executor.submit(() -> visitRecorder.record(user.getId()));
                assertThatThrownBy(() -> pending.get(1, TimeUnit.SECONDS)).isInstanceOf(TimeoutException.class);
                locked.withdraw("unusable");
                return pending;
            });
            visit.get(10, TimeUnit.SECONDS);
        } finally {
            executor.shutdownNow();
        }

        assertThat(visitDates(user.getId())).isEmpty();
    }

    @Test
    void 보관_정리는_6개월보다_오래된_날짜만_지운다() {
        User user = saveUser(new User(uniqueUsername("visit-retention"), "encoded"));
        LocalDate cutoff = LocalDate.now(clock).minusMonths(6);
        for (LocalDate date : List.of(cutoff.minusDays(1), cutoff, LocalDate.now(clock))) {
            jdbcTemplate.update("INSERT INTO user_daily_visits (visit_date, user_id) VALUES (?, ?)", date,
                    user.getId());
        }

        assertThat(statsRetentionJob.purgeVisits()).isEqualTo(1);
        assertThat(visitDates(user.getId())).containsExactly(cutoff, LocalDate.now(clock));
    }

    private User saveUser(User user) {
        User saved = userRepository.save(user);
        createdUserIds.add(saved.getId());
        return saved;
    }

    private List<LocalDate> visitDates(Long userId) {
        return jdbcTemplate.queryForList("SELECT visit_date FROM user_daily_visits WHERE user_id = ? "
                + "ORDER BY visit_date", LocalDate.class, userId);
    }
}
