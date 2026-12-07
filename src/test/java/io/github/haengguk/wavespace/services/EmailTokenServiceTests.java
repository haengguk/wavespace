package io.github.haengguk.wavespace.services;

import io.github.haengguk.wavespace.exceptions.BusinessException;
import io.github.haengguk.wavespace.exceptions.ErrorCode;
import io.github.haengguk.wavespace.models.EmailToken;
import io.github.haengguk.wavespace.models.EmailTokenPurpose;
import io.github.haengguk.wavespace.repositories.EmailTokenRepository;
import io.github.haengguk.wavespace.security.OpaqueTokens;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.ArgumentCaptor;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;

import java.time.Clock;
import java.time.Instant;
import java.time.LocalDateTime;
import java.time.ZoneOffset;
import java.util.Optional;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.inOrder;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

@ExtendWith(MockitoExtension.class)
class EmailTokenServiceTests {

    private static final Instant NOW = Instant.parse("2026-12-01T03:00:00Z");
    private static final LocalDateTime NOW_LOCAL = LocalDateTime.ofInstant(NOW, ZoneOffset.UTC);

    @Mock
    private EmailTokenRepository repository;

    private EmailTokenService service;
    private Clock clock;

    @BeforeEach
    void setUp() {
        clock = Clock.fixed(NOW, ZoneOffset.UTC);
        service = new EmailTokenService(repository, clock);
    }

    @Test
    void 발급은_이전_토큰을_무효화한_뒤_해시만_저장하고_원문을_돌려준다() {
        String raw = service.issue(1L, EmailTokenPurpose.RESET_PASSWORD, "a@mail.test");

        var order = inOrder(repository);
        order.verify(repository).invalidateUnused(1L, EmailTokenPurpose.RESET_PASSWORD, NOW_LOCAL);
        ArgumentCaptor<EmailToken> saved = ArgumentCaptor.forClass(EmailToken.class);
        order.verify(repository).save(saved.capture());
        assertThat(saved.getValue().getTokenHash()).isEqualTo(OpaqueTokens.sha256Hex(raw)).isNotEqualTo(raw);
        assertThat(saved.getValue().getExpiresAt()).isEqualTo(NOW_LOCAL.plusMinutes(30));
        assertThat(raw).hasSizeGreaterThanOrEqualTo(40);
    }

    @Test
    void 인증_토큰은_24시간_재설정_토큰은_30분_뒤_만료된다() {
        assertThat(EmailTokenPurpose.VERIFY_EMAIL.ttl().toHours()).isEqualTo(24);
        assertThat(EmailTokenPurpose.RESET_PASSWORD.ttl().toMinutes()).isEqualTo(30);
    }

    @Test
    void 사용하면_사용_시각이_찍히고_다시_쓸_수_없다() {
        EmailToken token = token(EmailTokenPurpose.VERIFY_EMAIL, NOW_LOCAL.plusHours(1));
        when(repository.findByTokenHashForUpdate(OpaqueTokens.sha256Hex("raw"))).thenReturn(Optional.of(token));

        assertThat(service.consume(" raw ", EmailTokenPurpose.VERIFY_EMAIL)).isSameAs(token);

        assertThat(token.isUsed()).isTrue();
        assertThatThrownBy(() -> service.consume("raw", EmailTokenPurpose.VERIFY_EMAIL))
                .isInstanceOf(BusinessException.class)
                .hasFieldOrPropertyWithValue("errorCode", ErrorCode.BAD_REQUEST)
                .hasMessage(EmailTokenService.INVALID_LINK_MESSAGE);
    }

    @Test
    void 만료_없음_목적_불일치_빈_값은_같은_메시지로_거절한다() {
        EmailToken expired = token(EmailTokenPurpose.VERIFY_EMAIL, NOW_LOCAL.minusDays(2));
        when(repository.findByTokenHashForUpdate(OpaqueTokens.sha256Hex("expired"))).thenReturn(Optional.of(expired));
        EmailToken other = token(EmailTokenPurpose.VERIFY_EMAIL, NOW_LOCAL.plusHours(1));
        when(repository.findByTokenHashForUpdate(OpaqueTokens.sha256Hex("other"))).thenReturn(Optional.of(other));
        when(repository.findByTokenHashForUpdate(OpaqueTokens.sha256Hex("missing"))).thenReturn(Optional.empty());

        for (String raw : new String[] {"expired", "missing", "  ", null}) {
            assertThatThrownBy(() -> service.consume(raw, EmailTokenPurpose.VERIFY_EMAIL))
                    .isInstanceOf(BusinessException.class)
                    .hasMessage(EmailTokenService.INVALID_LINK_MESSAGE);
        }
        assertThatThrownBy(() -> service.consume("other", EmailTokenPurpose.RESET_PASSWORD))
                .isInstanceOf(BusinessException.class)
                .hasMessage(EmailTokenService.INVALID_LINK_MESSAGE);
        assertThat(other.isUsed()).isFalse();
    }

    @Test
    void 정리는_만료_하루_뒤_행만_지운다() {
        when(repository.deleteExpiredBefore(any())).thenReturn(3);

        int deleted = service.purgeStale();

        assertThat(deleted).isEqualTo(3);
        verify(repository).deleteExpiredBefore(NOW_LOCAL.minusDays(1));
    }

    // 만료 시각은 생성 시각 기준이므로 ttl만큼 앞선 시각에서 만들어 원하는 만료 시점을 맞춤
    private EmailToken token(EmailTokenPurpose purpose, LocalDateTime expiresAt) {
        return new EmailToken(1L, purpose, "h".repeat(64), "a@mail.test", expiresAt.minus(purpose.ttl()));
    }
}
