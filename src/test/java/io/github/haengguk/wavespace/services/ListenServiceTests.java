package io.github.haengguk.wavespace.services;

import io.github.haengguk.wavespace.dto.ListenRequestDto;
import io.github.haengguk.wavespace.dto.ListenUpdateRequestDto;
import io.github.haengguk.wavespace.exceptions.BusinessException;
import io.github.haengguk.wavespace.exceptions.ErrorCode;
import io.github.haengguk.wavespace.models.Listen;
import io.github.haengguk.wavespace.models.ReviewTargetType;
import io.github.haengguk.wavespace.models.Song;
import io.github.haengguk.wavespace.models.User;
import io.github.haengguk.wavespace.repositories.AlbumRepository;
import io.github.haengguk.wavespace.repositories.ListenLaterRepository;
import io.github.haengguk.wavespace.repositories.ListenRepository;
import io.github.haengguk.wavespace.repositories.ReviewRepository;
import io.github.haengguk.wavespace.repositories.SongRepository;
import io.github.haengguk.wavespace.repositories.UserRepository;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.transaction.support.TransactionTemplate;

import java.time.Clock;
import java.time.Instant;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.time.ZoneId;
import java.util.Optional;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatCode;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyLong;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.verifyNoInteractions;
import static org.mockito.Mockito.when;

@ExtendWith(MockitoExtension.class)
class ListenServiceTests {

    private static final ZoneId SEOUL = ZoneId.of("Asia/Seoul");

    @Mock
    private ListenRepository listenRepository;
    @Mock
    private ListenLaterRepository listenLaterRepository;
    @Mock
    private ReviewRepository reviewRepository;
    @Mock
    private UserRepository userRepository;
    @Mock
    private SongRepository songRepository;
    @Mock
    private AlbumRepository albumRepository;
    @Mock
    private SongService songService;
    @Mock
    private AlbumService albumService;
    @Mock
    private TransactionTemplate transactionTemplate;

    private User owner;
    private Song song;

    @BeforeEach
    void setUp() {
        owner = new User();
        owner.setId(1L);
        song = new Song();
        song.setId(10L);
    }

    // 서울 시각 2026-12-01 00:30은 UTC로는 아직 11월 30일
    private ListenService serviceAt(String instant) {
        Clock clock = Clock.fixed(Instant.parse(instant), SEOUL);
        return new ListenService(listenRepository, listenLaterRepository, reviewRepository, userRepository,
                songRepository, albumRepository, songService, albumService, transactionTemplate, clock);
    }

    private Listen listenOf(User user, LocalDate listenedOn) {
        return Listen.ofSong(user, song, listenedOn, false, LocalDateTime.of(2026, 11, 30, 12, 0));
    }

    @Test
    void 서울_자정을_넘긴_직후에는_서울_기준_오늘까지_허용한다() {
        ListenService service = serviceAt("2026-11-30T15:30:00Z");

        assertThatCode(() -> service.validateListenedOn(LocalDate.of(2026, 12, 1))).doesNotThrowAnyException();
        assertThatThrownBy(() -> service.validateListenedOn(LocalDate.of(2026, 12, 2)))
                .isInstanceOfSatisfying(BusinessException.class,
                        e -> assertThat(e.getErrorCode()).isEqualTo(ErrorCode.BAD_REQUEST));
    }

    @Test
    void 서울_자정_직전에는_다음_날을_허용하지_않는다() {
        ListenService service = serviceAt("2026-12-01T14:59:59Z");

        assertThatCode(() -> service.validateListenedOn(LocalDate.of(2026, 12, 1))).doesNotThrowAnyException();
        assertThatThrownBy(() -> service.validateListenedOn(LocalDate.of(2026, 12, 2)))
                .isInstanceOf(BusinessException.class);
    }

    @Test
    void 서울_기준_자정이_지나면_다음_날까지_허용한다() {
        ListenService service = serviceAt("2026-12-01T15:00:00Z");

        assertThatCode(() -> service.validateListenedOn(LocalDate.of(2026, 12, 2))).doesNotThrowAnyException();
        assertThatThrownBy(() -> service.validateListenedOn(LocalDate.of(2026, 12, 3)))
                .isInstanceOf(BusinessException.class);
    }

    @Test
    void 날짜_하한은_1900년_1월_1일이다() {
        ListenService service = serviceAt("2026-12-01T03:00:00Z");

        assertThatCode(() -> service.validateListenedOn(LocalDate.of(1900, 1, 1))).doesNotThrowAnyException();
        assertThatThrownBy(() -> service.validateListenedOn(LocalDate.of(1899, 12, 31)))
                .isInstanceOf(BusinessException.class);
    }

    @Test
    void 날짜가_없으면_400이다() {
        ListenService service = serviceAt("2026-12-01T03:00:00Z");

        assertThatThrownBy(() -> service.validateListenedOn(null))
                .isInstanceOfSatisfying(BusinessException.class,
                        e -> assertThat(e.getErrorCode()).isEqualTo(ErrorCode.BAD_REQUEST));
    }

    @Test
    void 미래_날짜는_외부_조회와_저장_없이_거절한다() {
        ListenService service = serviceAt("2026-12-01T03:00:00Z");
        ListenRequestDto request = new ListenRequestDto(ReviewTargetType.SONG, 1234L, LocalDate.of(2026, 12, 3), false);

        assertThatThrownBy(() -> service.create(owner.getId(), request)).isInstanceOf(BusinessException.class);

        verifyNoInteractions(songService, albumService, transactionTemplate, listenRepository);
    }

    @Test
    void 아티스트는_외부_조회와_저장_없이_400이다() {
        ListenService service = serviceAt("2026-12-01T03:00:00Z");
        ListenRequestDto request = new ListenRequestDto(ReviewTargetType.ARTIST, 1234L, LocalDate.of(2026, 11, 30), false);

        assertThatThrownBy(() -> service.create(owner.getId(), request))
                .isInstanceOfSatisfying(BusinessException.class,
                        e -> assertThat(e.getErrorCode()).isEqualTo(ErrorCode.BAD_REQUEST));

        verifyNoInteractions(songService, albumService, transactionTemplate, listenRepository);
    }

    @Test
    void 기록한_사람이_아니면_수정할_수_없다() {
        ListenService service = serviceAt("2026-12-01T03:00:00Z");
        when(listenRepository.findDetailById(5L)).thenReturn(Optional.of(listenOf(owner, LocalDate.of(2026, 11, 29))));

        assertThatThrownBy(() -> service.update(5L, 2L,
                new ListenUpdateRequestDto(LocalDate.of(2026, 11, 28), false)))
                .isInstanceOfSatisfying(BusinessException.class,
                        e -> assertThat(e.getErrorCode()).isEqualTo(ErrorCode.FORBIDDEN));
    }

    @Test
    void 기록한_사람이_아니면_삭제할_수_없다() {
        ListenService service = serviceAt("2026-12-01T03:00:00Z");
        Listen listen = listenOf(owner, LocalDate.of(2026, 11, 29));
        when(listenRepository.findDetailById(5L)).thenReturn(Optional.of(listen));

        assertThatThrownBy(() -> service.delete(5L, 2L))
                .isInstanceOfSatisfying(BusinessException.class,
                        e -> assertThat(e.getErrorCode()).isEqualTo(ErrorCode.FORBIDDEN));

        verify(listenRepository, never()).delete(listen);
    }

    @Test
    void 없는_기록은_404이다() {
        ListenService service = serviceAt("2026-12-01T03:00:00Z");
        when(listenRepository.findDetailById(5L)).thenReturn(Optional.empty());

        assertThatThrownBy(() -> service.delete(5L, 1L))
                .isInstanceOfSatisfying(BusinessException.class,
                        e -> assertThat(e.getErrorCode()).isEqualTo(ErrorCode.NOT_FOUND));
    }

    @Test
    void 날짜를_같은_대상의_다른_기록_날짜로_바꾸면_409이다() {
        ListenService service = serviceAt("2026-12-01T03:00:00Z");
        Listen listen = listenOf(owner, LocalDate.of(2026, 11, 29));
        when(listenRepository.findDetailById(5L)).thenReturn(Optional.of(listen));
        when(listenRepository.existsByUserIdAndSongIdAndListenedOn(1L, 10L, LocalDate.of(2026, 11, 28)))
                .thenReturn(true);

        assertThatThrownBy(() -> service.update(5L, 1L,
                new ListenUpdateRequestDto(LocalDate.of(2026, 11, 28), false)))
                .isInstanceOfSatisfying(BusinessException.class,
                        e -> assertThat(e.getErrorCode()).isEqualTo(ErrorCode.CONFLICT));
        assertThat(listen.getListenedOn()).isEqualTo(LocalDate.of(2026, 11, 29));
    }

    @Test
    void 날짜를_그대로_두고_재감상_표시만_바꾸면_중복_검사를_하지_않는다() {
        ListenService service = serviceAt("2026-12-01T03:00:00Z");
        Listen listen = listenOf(owner, LocalDate.of(2026, 11, 29));
        when(listenRepository.findDetailById(5L)).thenReturn(Optional.of(listen));

        service.update(5L, 1L, new ListenUpdateRequestDto(LocalDate.of(2026, 11, 29), true));

        assertThat(listen.isRelisten()).isTrue();
        verify(listenRepository, never()).existsByUserIdAndSongIdAndListenedOn(anyLong(), anyLong(), any());
    }
}
