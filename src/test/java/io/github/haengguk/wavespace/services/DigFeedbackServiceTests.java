package io.github.haengguk.wavespace.services;

import io.github.haengguk.wavespace.config.DigPreferenceProperties;
import io.github.haengguk.wavespace.config.DigSessionProperties;
import io.github.haengguk.wavespace.config.TasteProperties;
import io.github.haengguk.wavespace.dto.DigFeedbackRequestDto;
import io.github.haengguk.wavespace.models.DigAction;
import io.github.haengguk.wavespace.models.Song;
import io.github.haengguk.wavespace.repositories.ArtistRepository;
import io.github.haengguk.wavespace.repositories.DigCandidateRepository;
import io.github.haengguk.wavespace.repositories.DigFeedbackRepository;
import io.github.haengguk.wavespace.repositories.FollowRepository;
import io.github.haengguk.wavespace.repositories.ListenLaterRepository;
import io.github.haengguk.wavespace.repositories.ReviewRepository;
import io.github.haengguk.wavespace.repositories.SongRepository;
import io.github.haengguk.wavespace.repositories.TasteMatchRepository;
import io.github.haengguk.wavespace.services.catalog.ArtistDigTrackOnDemandService;
import org.junit.jupiter.api.Test;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.support.TransactionTemplate;

import java.time.Clock;
import java.util.Optional;

import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.verifyNoInteractions;
import static org.mockito.Mockito.when;

// 설정에 따라 담은 뒤 수집 요청이 달라지는지만 확인. 저장과 커밋 순서는 DigFeedbackApiIntegrationTests
class DigFeedbackServiceTests {

    private static final long TRACK_ID = 100L;
    private static final DigFeedbackRequestDto SAVE =
            new DigFeedbackRequestDto(DigAction.SAVE, null, null, null, null, null);

    private final DigFeedbackRepository feedbackRepository = mock(DigFeedbackRepository.class);
    private final SongRepository songRepository = mock(SongRepository.class);
    private final ArtistDigTrackOnDemandService digTrackOnDemand = mock(ArtistDigTrackOnDemandService.class);

    @Test
    void 담는_즉시_수집을_켜면_담은_곡의_아티스트를_요청한다() {
        service(true).save(1L, TRACK_ID, SAVE);

        verify(digTrackOnDemand).requestInBackground(7L, "담은 가수");
    }

    @Test
    void 담는_즉시_수집을_끄면_판단만_저장한다() {
        service(false).save(1L, TRACK_ID, SAVE);

        verify(feedbackRepository).upsert(eq(1L), any(), eq("SAVE"), any(), any(), any(), any(), any(), any());
        verifyNoInteractions(digTrackOnDemand);
    }

    private DigFeedbackService service(boolean collectOnSave) {
        Song song = mock(Song.class);
        when(song.getItunesArtistId()).thenReturn(7L);
        when(song.getArtist()).thenReturn("담은 가수");
        when(songRepository.findByItunesTrackId(TRACK_ID)).thenReturn(Optional.of(song));
        return new DigFeedbackService(feedbackRepository, songRepository, mock(ArtistRepository.class),
                mock(ReviewRepository.class), mock(FollowRepository.class), mock(ListenLaterRepository.class),
                mock(DigCandidateRepository.class), mock(TasteMatchRepository.class),
                mock(DigSessionProperties.class), mock(TasteProperties.class), Clock.systemDefaultZone(),
                new TransactionTemplate(mock(PlatformTransactionManager.class)), digTrackOnDemand,
                new DigPreferenceProperties(4, 2, 90, 2, 2, 90, 30, collectOnSave), mock(SongVersionService.class));
    }
}
