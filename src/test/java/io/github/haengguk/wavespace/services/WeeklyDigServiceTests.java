package io.github.haengguk.wavespace.services;

import io.github.haengguk.wavespace.config.ClockConfig;
import io.github.haengguk.wavespace.config.DigWeeklyProperties;
import io.github.haengguk.wavespace.models.WeeklyDigCreatedBy;
import io.github.haengguk.wavespace.repositories.SongRepository;
import io.github.haengguk.wavespace.repositories.WeeklyDigRepository;
import io.github.haengguk.wavespace.repositories.WeeklyDigRepository.WeeklyDigRow;
import io.github.haengguk.wavespace.security.EmailVerificationPolicy;
import io.github.haengguk.wavespace.services.WeeklyDigService.Outcome;
import org.junit.jupiter.api.Test;

import java.time.Clock;
import java.time.Instant;
import java.time.LocalDate;
import java.util.List;
import java.util.Optional;
import java.util.Set;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyInt;
import static org.mockito.ArgumentMatchers.anyLong;
import static org.mockito.ArgumentMatchers.anySet;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.verifyNoInteractions;
import static org.mockito.Mockito.when;

class WeeklyDigServiceTests {

    private static final long USER_ID = 1L;
    // 2026-12-14(월) 09:00 한국 시간
    private static final Clock CLOCK = Clock.fixed(Instant.parse("2026-12-14T00:00:00Z"), ClockConfig.SERVICE_ZONE);
    private static final LocalDate WEEK = LocalDate.of(2026, 12, 14);

    private final DigSessionService digSessionService = mock(DigSessionService.class);
    private final DigCandidateFinder finder = mock(DigCandidateFinder.class);
    private final WeeklyDigRepository repository = mock(WeeklyDigRepository.class);
    private final WeeklyDigWriter writer = mock(WeeklyDigWriter.class);
    private final WeeklyDigService service = new WeeklyDigService(digSessionService, finder, repository, writer,
            new WeeklyDigReasons(), mock(SongRepository.class), mock(PreviewService.class),
            mock(EmailVerificationPolicy.class), new DigWeeklyProperties(15, 5, 4, true, "0 0 6 * * MON", 30, 12, 500),
            CLOCK);

    @Test
    void 고르는_사이_다른_요청이_묶음을_저장해_곡이_모자라_보이면_그_묶음을_쓴다() {
        when(repository.find(USER_ID, WEEK)).thenReturn(Optional.empty())
                .thenReturn(Optional.of(new WeeklyDigRow(40L, WEEK, 10)));
        noCandidates();

        assertThat(service.ensureCurrent(USER_ID, WeeklyDigCreatedBy.OPEN)).isEqualTo(Outcome.EXISTING);
        verifyNoInteractions(writer);
    }

    @Test
    void 저장된_묶음_없이_곡이_모자라면_후보_부족이다() {
        when(repository.find(USER_ID, WEEK)).thenReturn(Optional.empty());
        noCandidates();

        assertThat(service.ensureCurrent(USER_ID, WeeklyDigCreatedBy.OPEN)).isEqualTo(Outcome.NOT_ENOUGH);
        verifyNoInteractions(writer);
    }

    private void noCandidates() {
        when(finder.weeklyDigKeys(anyLong(), any(), any())).thenReturn(Set.of());
        when(digSessionService.pickWeekly(anyLong(), any(), anySet(), anyInt())).thenReturn(List.of());
    }
}
