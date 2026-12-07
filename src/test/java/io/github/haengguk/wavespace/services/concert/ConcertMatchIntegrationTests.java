package io.github.haengguk.wavespace.services.concert;

import io.github.haengguk.wavespace.models.Artist;
import io.github.haengguk.wavespace.models.ArtistAlias;
import io.github.haengguk.wavespace.models.ArtistAliasSource;
import io.github.haengguk.wavespace.models.Concert;
import io.github.haengguk.wavespace.models.ConcertDetails;
import io.github.haengguk.wavespace.models.ConcertListing;
import io.github.haengguk.wavespace.models.Song;
import io.github.haengguk.wavespace.repositories.ArtistAliasRepository;
import io.github.haengguk.wavespace.repositories.ArtistRepository;
import io.github.haengguk.wavespace.repositories.ConcertRepository;
import io.github.haengguk.wavespace.repositories.SongRepository;
import io.github.haengguk.wavespace.services.catalog.ArtistNames;
import io.github.haengguk.wavespace.services.catalog.ArtistRegistrar;
import io.github.haengguk.wavespace.services.concert.ConcertMatchService.MatchResult;
import io.github.haengguk.wavespace.support.PostgreSqlIntegrationTest;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.jdbc.core.JdbcTemplate;

import java.time.Clock;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.util.List;
import java.util.Map;
import java.util.concurrent.atomic.AtomicLong;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.tuple;

@PostgreSqlIntegrationTest
class ConcertMatchIntegrationTests {

    private static final AtomicLong IDS = new AtomicLong(System.nanoTime() % 1_000_000_000L * 1_000 + 900);

    @Autowired
    private ConcertMatchService matchService;
    @Autowired
    private ConcertRepository concertRepository;
    @Autowired
    private ArtistRepository artistRepository;
    @Autowired
    private ArtistAliasRepository aliasRepository;
    @Autowired
    private SongRepository songRepository;
    @Autowired
    private ArtistRegistrar artistRegistrar;
    @Autowired
    private JdbcTemplate jdbcTemplate;
    @Autowired
    private Clock clock;

    private LocalDate today;

    @BeforeEach
    void setUp() {
        jdbcTemplate.update("delete from concert_artists");
        jdbcTemplate.update("delete from concert_ticket_links");
        jdbcTemplate.update("delete from concerts");
        // 매칭이 곡의 아티스트를 등록하고 이름 별칭을 채우므로, 다른 테스트가 남긴 곡·아티스트는 미리 등록하고
        // 공연명에 걸릴 수 없는 iTunes 별칭 하나만 남겨 실제 이름이 매칭에 끼어들지 않게 함. 이름은 다른 테스트가 쓰므로 유지
        while (artistRegistrar.registerNewArtists(500) == 500) {
            // 남은 곡 아티스트가 없을 때까지 등록
        }
        jdbcTemplate.update("delete from artist_aliases");
        jdbcTemplate.update("""
                insert into artist_aliases (artist_id, alias, normalized, source)
                select id, 'placeholder-' || id, 'placeholder' || id, 'ITUNES' from artists
                """);
        today = LocalDate.now(clock);
    }

    @Test
    void 공연명과_출연진으로_연결을_만들고_후보는_따로_표시한다() {
        Artist silicaGel = artist("Silica Gel", "실리카겔");
        Artist gummy = artist("GUMMY");
        alias(gummy, "박지연", ArtistAliasSource.WIKIDATA_ALIAS);
        Concert solo = concert("실리카겔 단독 공연, POWER ANDRE 99", null);
        Concert other = concert("크리스마스 콘서트", "박지연");

        MatchResult result = matchService.matchSince(today.minusDays(90));

        assertThat(result.created()).isEqualTo(2);
        assertThat(links(solo)).containsExactly(Map.of("artist_id", silicaGel.getId(), "status", "CONFIRMED",
                "match_source", "TITLE", "matched_alias", "실리카겔"));
        assertThat(links(other)).containsExactly(Map.of("artist_id", gummy.getId(), "status", "SUGGESTED",
                "match_source", "CAST", "matched_alias", "박지연"));
    }

    @Test
    void 근거가_사라진_자동_연결은_지우고_거절과_수동_연결은_남긴다() {
        Artist silicaGel = artist("Silica Gel", "실리카겔");
        Artist rejected = artist("수상한스테이지");
        Artist manual = artist("손으로 연결한 가수");
        Concert concert = concert("실리카겔 단독 공연 수상한스테이지", null);
        matchService.matchSince(today.minusDays(90));
        jdbcTemplate.update("update concert_artists set status = 'REJECTED' where artist_id = ?", rejected.getId());
        jdbcTemplate.update("""
                insert into concert_artists (concert_id, artist_id, status, match_source, created_at, updated_at)
                values (?, ?, 'CONFIRMED', 'MANUAL', now(), now())
                """, concert.getId(), manual.getId());

        jdbcTemplate.update("delete from artist_aliases where artist_id in (?, ?)", silicaGel.getId(),
                rejected.getId());
        MatchResult result = matchService.matchSince(today.minusDays(90));

        assertThat(result.removed()).isEqualTo(1);
        assertThat(links(concert)).extracting(row -> row.get("artist_id"))
                .containsExactlyInAnyOrder(rejected.getId(), manual.getId());
        assertThat(jdbcTemplate.queryForObject("select status from concert_artists where artist_id = ?",
                String.class, rejected.getId())).isEqualTo("REJECTED");
    }

    @Test
    void 새_별칭이_생기면_후보가_확정으로_바뀐다() {
        Artist gummy = artist("GUMMY");
        alias(gummy, "박지연", ArtistAliasSource.WIKIDATA_ALIAS);
        Concert concert = concert("거미 콘서트", "박지연");
        matchService.matchSince(today.minusDays(90));
        assertThat(links(concert)).extracting(row -> row.get("status")).containsExactly("SUGGESTED");

        alias(gummy, "거미", ArtistAliasSource.WIKIDATA_LABEL);
        MatchResult result = matchService.matchSince(today.minusDays(90));

        assertThat(result.updated()).isEqualTo(1);
        assertThat(links(concert)).extracting(row -> row.get("status")).containsExactly("CONFIRMED");
    }

    @Test
    void 사진_수집을_거치지_않은_아티스트도_곡_이름으로_등록해_연결한다() {
        long itunesArtistId = IDS.incrementAndGet();
        saveSong(itunesArtistId, "새소년");
        Concert concert = concert("새소년 단독 콘서트", null);

        matchService.matchSince(today.minusDays(90));

        Artist registered = artistRepository.findByItunesArtistId(itunesArtistId).orElseThrow();
        assertThat(aliasRepository.findByArtistId(registered.getId()))
                .extracting(ArtistAlias::getAlias, ArtistAlias::getSource)
                .containsExactly(tuple("새소년", ArtistAliasSource.ITUNES));
        assertThat(links(concert)).containsExactly(Map.of("artist_id", registered.getId(), "status", "CONFIRMED",
                "match_source", "TITLE", "matched_alias", "새소년"));
    }

    @Test
    void 이름_별칭이_없는_기존_아티스트는_채우고_같은_수동_별칭은_그대로_둔다() {
        Artist bare = artistRepository.saveAndFlush(new Artist(IDS.incrementAndGet(), "잔나비"));
        Artist manual = artistRepository.saveAndFlush(new Artist(IDS.incrementAndGet(), "Hyukoh"));
        alias(manual, "HYUKOH", ArtistAliasSource.MANUAL);
        Concert concert = concert("잔나비 전국 투어", null);

        matchService.matchSince(today.minusDays(90));

        assertThat(aliasRepository.findByArtistId(bare.getId()))
                .extracting(ArtistAlias::getSource).containsExactly(ArtistAliasSource.ITUNES);
        assertThat(aliasRepository.findByArtistId(manual.getId()))
                .extracting(ArtistAlias::getAlias, ArtistAlias::getSource)
                .containsExactly(tuple("HYUKOH", ArtistAliasSource.MANUAL));
        assertThat(links(concert)).extracting(row -> row.get("artist_id")).containsExactly(bare.getId());
    }

    @Test
    void 기간이_지난_공연은_다시_맞추지_않는다() {
        artist("Silica Gel", "실리카겔");
        Concert old = concert("실리카겔 단독 공연", null, today.minusDays(200));

        MatchResult result = matchService.matchSince(today.minusDays(90));

        assertThat(result.concerts()).isZero();
        assertThat(links(old)).isEmpty();
    }

    private List<Map<String, Object>> links(Concert concert) {
        return jdbcTemplate.queryForList("""
                select artist_id, status, match_source, matched_alias from concert_artists
                where concert_id = ? order by artist_id
                """, concert.getId());
    }

    private Artist artist(String itunesName, String... labels) {
        long itunesArtistId = IDS.incrementAndGet();
        Artist artist = artistRepository.saveAndFlush(new Artist(itunesArtistId, itunesName));
        alias(artist, itunesName, ArtistAliasSource.ITUNES);
        for (String label : labels) {
            alias(artist, label, ArtistAliasSource.WIKIDATA_LABEL);
        }
        return artist;
    }

    private void alias(Artist artist, String alias, ArtistAliasSource source) {
        aliasRepository.saveAndFlush(new ArtistAlias(artist, alias, ArtistNames.normalize(alias), source));
    }

    private void saveSong(long itunesArtistId, String artistName) {
        Song song = new Song();
        song.setItunesTrackId(IDS.incrementAndGet());
        song.setTitle("곡");
        song.setArtist(artistName);
        song.setGenre("K-Pop");
        song.setItunesArtistId(itunesArtistId);
        songRepository.saveAndFlush(song);
    }

    private Concert concert(String title, String cast) {
        return concert(title, cast, today.plusDays(10));
    }

    private Concert concert(String title, String cast, LocalDate date) {
        String kopisId = "PF" + IDS.incrementAndGet() % 1_000_000_000L;
        LocalDateTime now = LocalDateTime.now(clock);
        ConcertListing listing = new ConcertListing(title, "대중음악", date, date, "공연장", null, null, false);
        Concert concert = new Concert(kopisId, listing, now);
        concert.applyDetail(listing, null, new ConcertDetails(cast, null, null, null, null, null, null, false, false,
                null, List.of()), now);
        return concertRepository.saveAndFlush(concert);
    }
}
