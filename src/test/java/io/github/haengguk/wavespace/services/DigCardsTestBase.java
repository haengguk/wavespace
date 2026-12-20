package io.github.haengguk.wavespace.services;

import io.github.haengguk.wavespace.config.DigPreferenceProperties;
import io.github.haengguk.wavespace.config.DigSessionProperties;
import io.github.haengguk.wavespace.config.TasteProperties;
import io.github.haengguk.wavespace.dto.DigCardDto;
import io.github.haengguk.wavespace.dto.DigFeedbackRequestDto;
import io.github.haengguk.wavespace.dto.PreviewTrackResponseDto;
import io.github.haengguk.wavespace.models.DigAction;
import io.github.haengguk.wavespace.models.Song;
import io.github.haengguk.wavespace.repositories.ArtistRepository;
import io.github.haengguk.wavespace.repositories.DigCandidateRepository;
import io.github.haengguk.wavespace.repositories.SongRepository;
import io.github.haengguk.wavespace.repositories.UserRepository;
import io.github.haengguk.wavespace.services.PreviewService.SongPreviews;
import io.github.haengguk.wavespace.services.catalog.ArtistDigTrackOnDemandService;
import io.github.haengguk.wavespace.services.catalog.ArtistSimilarSyncService;
import io.github.haengguk.wavespace.services.catalog.ItunesArtistResolver;
import io.github.haengguk.wavespace.support.DigFixture;
import io.github.haengguk.wavespace.support.DigFixture.TestArtist;
import io.github.haengguk.wavespace.support.PostgreSqlIntegrationTest;
import org.junit.jupiter.api.BeforeEach;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.core.namedparam.NamedParameterJdbcTemplate;
import org.springframework.test.context.bean.override.mockito.MockitoBean;

import java.time.Clock;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.stream.Collectors;

import static org.mockito.ArgumentMatchers.anyList;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.when;

// 실제 PostgreSQL 조회로 설정과 날짜를 바꿔 가며 판을 만드는 테스트의 공통 준비. 미리듣기는 모든 곡에 있는 것으로 둠
@PostgreSqlIntegrationTest
abstract class DigCardsTestBase {

    // 쓰지는 않지만 DigSessionApiIntegrationTests와 같은 모의 객체를 둬 컨텍스트를 함께 씀
    @MockitoBean
    private ItunesClient itunesClient;
    @MockitoBean
    private ArtistDigTrackOnDemandService digOnDemand;

    @Autowired
    protected JdbcTemplate jdbc;
    @Autowired
    protected DigCandidateRepository repository;
    @Autowired
    protected Clock clock;
    @Autowired
    private UserRepository userRepository;
    @Autowired
    private SongRepository songRepository;
    @Autowired
    private ArtistRepository artistRepository;
    @Autowired
    private ArtistSimilarSyncService similarSync;
    @Autowired
    private DigFeedbackService feedbackService;
    @Autowired
    private DigSessionProperties defaults;
    @Autowired
    private DigPreferenceProperties preferences;
    @Autowired
    private TasteProperties tasteProperties;

    private final PreviewService previewService = mock(PreviewService.class);
    protected DigFixture fixture;

    @BeforeEach
    void prepare() {
        fixture = new DigFixture(jdbc, userRepository);
        jdbc.update("DELETE FROM chart_entries");
        jdbc.update("DELETE FROM genre_top_tracks");
        when(previewService.songPreviews(anyList())).thenAnswer(invocation -> {
            List<Song> songs = invocation.getArgument(0);
            return new SongPreviews(songs.stream().collect(Collectors.toMap(Song::getItunesTrackId,
                    song -> new PreviewTrackResponseDto(song.getItunesTrackId(), null, null, null, "preview"))), false);
        });
    }

    protected DigSessionService service(int domesticCards, boolean subgenreEnabled) {
        return service(domesticCards, subgenreEnabled, clock);
    }

    protected DigSessionService service(int domesticCards, boolean subgenreEnabled, Clock clock) {
        DigSessionProperties properties = properties(domesticCards, subgenreEnabled);
        return new DigSessionService(finder(properties, clock), songRepository, artistRepository, previewService,
                digOnDemand, similarSync, mock(ItunesArtistResolver.class), properties, preferences, clock);
    }

    protected DigCandidateFinder finder(DigSessionProperties properties, Clock clock) {
        return new DigCandidateFinder(repository(clock), tasteProperties, preferences, properties);
    }

    protected DigCandidateRepository repository(Clock clock) {
        return new DigCandidateRepository(new NamedParameterJdbcTemplate(jdbc), clock);
    }

    protected DigSessionProperties properties(int domesticCards, boolean subgenreEnabled) {
        return new DigSessionProperties(0.5, 0.2, 0.4, 0.7, defaults.indieDistributors(), defaults.domesticLabels(), 30,
                domesticCards, subgenreEnabled);
    }

    // 카드가 준 출처를 그대로 돌려보내는 화면처럼 판단
    protected void judge(long userId, DigCardDto card) {
        feedbackService.save(userId, card.song().itunesTrackId(), new DigFeedbackRequestDto(DigAction.SKIP,
                card.source(), card.reason().seedArtist().itunesArtistId(), card.reason().seedKind(), null, null));
    }

    protected Map<String, Object> origin(long userId, TestArtist artist) {
        return jdbc.queryForMap("SELECT source, seed_kind, seed_artist_id FROM dig_feedback WHERE user_id = ? "
                + "AND song_id = ?", userId, artist.songId());
    }

    protected static Map<Long, DigCardDto> byArtist(List<DigCardDto> cards) {
        Map<Long, DigCardDto> byArtist = new HashMap<>();
        cards.forEach(card -> byArtist.put(card.song().itunesArtistId(), card));
        return byArtist;
    }
}
