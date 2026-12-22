package io.github.haengguk.wavespace.controllers;

import io.github.haengguk.wavespace.config.JwtUtil;
import io.github.haengguk.wavespace.dto.DigFeedbackRequestDto;
import io.github.haengguk.wavespace.models.DigAction;
import io.github.haengguk.wavespace.models.User;
import io.github.haengguk.wavespace.repositories.UserRepository;
import io.github.haengguk.wavespace.services.DigFeedbackService;
import io.github.haengguk.wavespace.services.WithdrawalService;
import io.github.haengguk.wavespace.services.catalog.ArtistDigTrackOnDemandService;
import io.github.haengguk.wavespace.support.PostgreSqlIntegrationTest;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.http.MediaType;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.ResultActions;
import org.springframework.transaction.support.TransactionSynchronizationManager;

import java.sql.Timestamp;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.concurrent.atomic.AtomicBoolean;
import java.util.concurrent.atomic.AtomicInteger;
import java.util.concurrent.atomic.AtomicLong;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.Mockito.times;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.verifyNoInteractions;
import static org.mockito.Mockito.verifyNoMoreInteractions;
import static org.mockito.Mockito.when;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.delete;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

// 판단 저장·되돌리기, 디깅한 곡 목록, 출처 검증, 탈퇴 정리를 실제 PostgreSQL에서 확인
@PostgreSqlIntegrationTest
class DigFeedbackApiIntegrationTests {

    private static final AtomicLong IDS = new AtomicLong(System.nanoTime() % 1_000_000_000L * 1_000 + 900);

    @Autowired
    private MockMvc mockMvc;
    @Autowired
    private JwtUtil jwtUtil;
    @Autowired
    private UserRepository userRepository;
    @Autowired
    private PasswordEncoder passwordEncoder;
    @Autowired
    private WithdrawalService withdrawalService;
    @Autowired
    private JdbcTemplate jdbc;
    @Autowired
    private DigFeedbackService feedbackService;
    @MockitoBean
    private ArtistDigTrackOnDemandService digTrackOnDemand;

    private final List<Long> createdUsers = new ArrayList<>();

    // 같은 컨테이너의 다른 통합 테스트가 곡·사용자를 통째로 지우므로, 그 정리가 모르는 판단·리스트는 직접 삭제
    @AfterEach
    void tearDown() {
        for (Long userId : createdUsers) {
            jdbc.update("DELETE FROM dig_feedback WHERE user_id = ?", userId);
            jdbc.update("DELETE FROM list_items WHERE list_id IN (SELECT id FROM lists WHERE user_id = ?)", userId);
            jdbc.update("DELETE FROM lists WHERE user_id = ?", userId);
            jdbc.update("DELETE FROM taste_neighbors WHERE user_id = ? OR neighbor_id = ?", userId, userId);
        }
    }

    @Test
    void 담기는_디깅_기록에만_남고_나중에_듣기에는_넣지_않으며_다시_판단하면_같은_줄을_갱신한다() throws Exception {
        User me = user("dig-save");
        long song = song(IDS.incrementAndGet());
        long track = trackIdOf(song);

        judge(me, track, "{\"action\":\"SAVE\",\"source\":\"CHART\"}")
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.itunesTrackId").value(track))
                .andExpect(jsonPath("$.action").value("SAVE"))
                .andExpect(jsonPath("$.listenLaterAdded").doesNotExist());
        Map<String, Object> saved = feedback(me, song);
        assertThat(saved).containsEntry("action", "SAVE").containsEntry("source", "CHART");
        assertThat(listenLaterCount(me, song)).isZero();

        judge(me, track, "{\"action\":\"SKIP\",\"source\":\"CHART\"}").andExpect(status().isOk());

        Map<String, Object> skipped = feedback(me, song);
        assertThat(skipped).containsEntry("action", "SKIP");
        assertThat(skipped.get("created_at")).isEqualTo(saved.get("created_at"));
        assertThat((Timestamp) skipped.get("updated_at")).isAfterOrEqualTo((Timestamp) saved.get("updated_at"));
        assertThat(jdbc.queryForObject("SELECT COUNT(*) FROM dig_feedback WHERE user_id = ?", Integer.class,
                me.getId())).isEqualTo(1);
        assertThat(listenLaterCount(me, song)).isZero();
    }

    @Test
    void 담으면_저장을_커밋한_뒤_그_아티스트의_수집을_뒷줄에_요청한다() throws Exception {
        User me = user("dig-collect");
        long itunesArtistId = IDS.incrementAndGet();
        long song = song(itunesArtistId);
        String artistName = jdbc.queryForObject("SELECT artist FROM songs WHERE id = ?", String.class, song);
        AtomicBoolean transactionActive = new AtomicBoolean(true);
        AtomicInteger savedRows = new AtomicInteger();
        when(digTrackOnDemand.requestInBackground(itunesArtistId, artistName)).thenAnswer(invocation -> {
            transactionActive.set(TransactionSynchronizationManager.isActualTransactionActive());
            savedRows.set(feedbackCount(me, song));
            return true;
        });

        judge(me, trackIdOf(song), "{\"action\":\"SAVE\"}").andExpect(status().isOk());

        verify(digTrackOnDemand).requestInBackground(itunesArtistId, artistName);
        assertThat(transactionActive).isFalse();
        assertThat(savedRows).hasValue(1);

        // 담은 곡 목록에서 되돌려 다시 담는 것도 같은 경로
        judge(me, trackIdOf(song), "{\"action\":\"SKIP\"}").andExpect(status().isOk());
        judge(me, trackIdOf(song), "{\"action\":\"SAVE\"}").andExpect(status().isOk());
        verify(digTrackOnDemand, times(2)).requestInBackground(itunesArtistId, artistName);
        verifyNoMoreInteractions(digTrackOnDemand);
    }

    @Test
    void 넘기기와_평가와_저장하지_못한_담기는_수집을_요청하지_않는다() throws Exception {
        User me = user("dig-no-collect");
        long song = song(IDS.incrementAndGet());
        review(me, song, 9);

        judge(me, trackIdOf(song), "{\"action\":\"SKIP\"}").andExpect(status().isOk());
        judge(me, trackIdOf(song), "{\"action\":\"RATE\"}").andExpect(status().isOk());
        judge(me, IDS.incrementAndGet(), "{\"action\":\"SAVE\"}").andExpect(status().isNotFound());
        // 없는 사용자라 외래 키에 걸려 저장이 되돌려짐
        assertThatThrownBy(() -> feedbackService.save(-1L, trackIdOf(song),
                new DigFeedbackRequestDto(DigAction.SAVE, null, null, null, null, null)))
                .isInstanceOf(DataIntegrityViolationException.class);

        verifyNoInteractions(digTrackOnDemand);
    }

    @Test
    void 없는_곡은_404이고_판단이_없거나_틀리면_400이다() throws Exception {
        User me = user("dig-invalid");
        long track = trackIdOf(song(IDS.incrementAndGet()));

        judge(me, IDS.incrementAndGet(), "{\"action\":\"SAVE\"}").andExpect(status().isNotFound());
        judge(me, track, "{\"source\":\"CHART\"}").andExpect(status().isBadRequest());
        judge(me, track, "{\"action\":\"LIKE\"}").andExpect(status().isBadRequest());
        judge(me, track, "{\"action\":\"SKIP\",\"source\":\"GUESS\"}").andExpect(status().isBadRequest());
    }

    @Test
    void 평가는_리뷰를_남긴_곡만_기록된다() throws Exception {
        User me = user("dig-rate");
        long song = song(IDS.incrementAndGet());

        judge(me, trackIdOf(song), "{\"action\":\"RATE\"}")
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.message").value("별점을 남긴 곡만 평가로 기록할 수 있습니다."));
        review(me, song, 7);

        judge(me, trackIdOf(song), "{\"action\":\"RATE\"}").andExpect(status().isOk());
        assertThat(feedback(me, song)).containsEntry("action", "RATE");
    }

    @Test
    void 출처는_서버가_다시_확인한_것만_저장하고_맞지_않으면_출처를_모두_비운다() throws Exception {
        User me = user("dig-origin");
        User friend = user("dig-origin-friend");
        User stranger = user("dig-origin-stranger");
        User curator = user("dig-origin-curator");
        jdbc.update("INSERT INTO follows (follower_id, followee_id, created_at) VALUES (?, ?, LOCALTIMESTAMP)",
                me.getId(), friend.getId());

        long seedItunes = IDS.incrementAndGet();
        long seedArtist = artist(seedItunes);
        long similarItunes = IDS.incrementAndGet();
        long similarArtist = artist(similarItunes);
        jdbc.update("""
                INSERT INTO artist_similars (artist_id, position, similar_mbid, similar_name, score, similar_artist_id)
                VALUES (?, 1, ?, '비슷한 가수', 50, ?)
                """, seedArtist, "mbid-" + similarArtist, similarArtist);
        long similarSong = song(similarItunes);
        long forgedSimilar = song(IDS.incrementAndGet());
        assertOrigin(me, similarSong, "SIMILAR_ARTIST", "\"seedArtistId\":" + seedItunes, "SIMILAR_ARTIST",
                seedArtist, null, null);
        assertOrigin(me, forgedSimilar, "SIMILAR_ARTIST", "\"seedArtistId\":" + seedItunes, null, null, null, null);

        long friendSong = song(IDS.incrementAndGet());
        review(friend, friendSong, 8);
        long strangerSong = song(IDS.incrementAndGet());
        review(stranger, strangerSong, 10);
        long lukewarmSong = song(IDS.incrementAndGet());
        review(friend, lukewarmSong, 6);
        assertOrigin(me, friendSong, "FRIEND_RATING", "\"viaUserId\":" + friend.getId(), "FRIEND_RATING", null,
                friend.getId(), null);
        assertOrigin(me, strangerSong, "FRIEND_RATING", "\"viaUserId\":" + stranger.getId(), null, null, null, null);
        assertOrigin(me, lukewarmSong, "FRIEND_RATING", "\"viaUserId\":" + friend.getId(), null, null, null, null);

        long listSong = song(IDS.incrementAndGet());
        long publicList = list(curator, false);
        listItem(publicList, listSong);
        long privateSong = song(IDS.incrementAndGet());
        long privateList = list(curator, true);
        listItem(privateList, privateSong);
        assertOrigin(me, listSong, "LIST_NEIGHBOR", "\"viaListId\":" + publicList, "LIST_NEIGHBOR", null, null,
                publicList);
        assertOrigin(me, privateSong, "LIST_NEIGHBOR", "\"viaListId\":" + privateList, null, null, null, null);

        long knownItunes = IDS.incrementAndGet();
        long knownArtist = artist(knownItunes);
        review(me, song(knownItunes), 9);
        long knownSong = song(knownItunes);
        long mismatched = song(IDS.incrementAndGet());
        assertOrigin(me, knownSong, "KNOWN_ARTIST", "\"seedArtistId\":" + knownItunes, "KNOWN_ARTIST", knownArtist,
                null, null);
        assertOrigin(me, mismatched, "KNOWN_ARTIST", "\"seedArtistId\":" + knownItunes, null, null, null, null);

        long chartSong = song(IDS.incrementAndGet());
        assertOrigin(me, chartSong, "CHART", "\"viaUserId\":" + friend.getId(), "CHART", null, null, null);
    }

    @Test
    void 한_다리_건넌_출처는_시드와_이어진_아티스트가_그_아티스트를_꼽았을_때만_저장한다() throws Exception {
        User me = user("dig-second-hop-origin");
        long seedItunes = IDS.incrementAndGet();
        long seedArtist = artist(seedItunes);
        long linkedBySeed = artist(IDS.incrementAndGet());
        similar(seedArtist, linkedBySeed);
        long linkingSeed = artist(IDS.incrementAndGet());
        similar(linkingSeed, seedArtist);
        long stranger = artist(IDS.incrementAndGet());

        for (long via : new long[] {linkedBySeed, linkingSeed}) {
            long targetItunes = IDS.incrementAndGet();
            similar(via, artist(targetItunes));
            assertSeed(me, song(targetItunes), "SIMILAR_OF_SIMILAR", seedItunes, "SEED", seedArtist, "SEED");
        }
        long unrelatedItunes = IDS.incrementAndGet();
        similar(stranger, artist(unrelatedItunes));
        assertOrigin(me, song(unrelatedItunes), "SIMILAR_OF_SIMILAR", "\"seedArtistId\":" + seedItunes, null, null,
                null, null);
        // 시드 자신의 곡은 소개한 곡이 아님
        assertOrigin(me, song(seedItunes), "SIMILAR_OF_SIMILAR", "\"seedArtistId\":" + seedItunes, null, null, null,
                null);
    }

    @Test
    void 취향_이웃_출처는_지금_70퍼센트_이상_이웃이_그_곡에_4점5_이상을_줬을_때만_저장한다() throws Exception {
        User me = user("dig-taste");
        User close = user("dig-taste-close");
        User far = user("dig-taste-far");
        User stranger = user("dig-taste-stranger");
        neighbor(me, close, 80);
        neighbor(me, far, 60);

        long closeSong = song(IDS.incrementAndGet());
        review(close, closeSong, 9);
        long lukewarmSong = song(IDS.incrementAndGet());
        review(close, lukewarmSong, 8);
        long farSong = song(IDS.incrementAndGet());
        review(far, farSong, 10);
        long strangerSong = song(IDS.incrementAndGet());
        review(stranger, strangerSong, 10);
        assertOrigin(me, closeSong, "TASTE_NEIGHBOR", "\"viaUserId\":" + close.getId(), "TASTE_NEIGHBOR", null,
                close.getId(), null);
        assertOrigin(me, lukewarmSong, "TASTE_NEIGHBOR", "\"viaUserId\":" + close.getId(), null, null, null, null);
        assertOrigin(me, farSong, "TASTE_NEIGHBOR", "\"viaUserId\":" + far.getId(), null, null, null, null);
        assertOrigin(me, strangerSong, "TASTE_NEIGHBOR", "\"viaUserId\":" + stranger.getId(), null, null, null,
                null);

        // 카드를 보고 팔로우한 뒤 판단해도 출처는 그대로
        jdbc.update("INSERT INTO follows (follower_id, followee_id, created_at) VALUES (?, ?, LOCALTIMESTAMP)",
                me.getId(), close.getId());
        long followedSong = song(IDS.incrementAndGet());
        review(close, followedSong, 10);
        assertOrigin(me, followedSong, "TASTE_NEIGHBOR", "\"viaUserId\":" + close.getId(), "TASTE_NEIGHBOR", null,
                close.getId(), null);
        jdbc.update("DELETE FROM follows WHERE follower_id = ?", me.getId());
    }

    @Test
    void 아티스트_시드의_대체_출처도_서버가_다시_확인한_것만_저장한다() throws Exception {
        User me = user("dig-fallback-origin");
        User fan = user("dig-fallback-fan");
        long seedItunes = IDS.incrementAndGet();
        long seedArtist = artist(seedItunes);

        long reverseItunes = IDS.incrementAndGet();
        long reverseArtist = artist(reverseItunes);
        jdbc.update("""
                INSERT INTO artist_similars (artist_id, position, similar_mbid, similar_name, score, similar_artist_id)
                VALUES (?, 1, ?, '시드', 50, ?)
                """, reverseArtist, "mbid-" + seedArtist, seedArtist);
        assertOrigin(me, song(reverseItunes), "SIMILAR_ARTIST", "\"seedArtistId\":" + seedItunes, "SIMILAR_ARTIST",
                seedArtist, null, null);

        long labelItunes = IDS.incrementAndGet();
        long labelArtist = artist(labelItunes);
        long distributorItunes = IDS.incrementAndGet();
        long distributorArtist = artist(distributorItunes);
        long bigItunes = IDS.incrementAndGet();
        long bigArtist = artist(bigItunes);
        label(seedArtist, "LABEL", "작은 레이블 " + seedItunes);
        label(labelArtist, "LABEL", "작은 레이블 " + seedItunes);
        label(seedArtist, "DISTRIBUTOR", "poclanos");
        label(distributorArtist, "DISTRIBUTOR", "poclanos");
        label(seedArtist, "DISTRIBUTOR", "ygplus");
        label(bigArtist, "DISTRIBUTOR", "ygplus");
        // 레이블 칸에 적힌 큰 유통사
        long stoneItunes = IDS.incrementAndGet();
        long stoneArtist = artist(stoneItunes);
        label(seedArtist, "LABEL", "stonemusic");
        label(stoneArtist, "LABEL", "stonemusic");
        assertOrigin(me, song(stoneItunes), "LABEL_MATE", "\"seedArtistId\":" + seedItunes, null, null, null, null);
        assertOrigin(me, song(labelItunes), "LABEL_MATE", "\"seedArtistId\":" + seedItunes, "LABEL_MATE",
                seedArtist, null, null);
        assertOrigin(me, song(distributorItunes), "LABEL_MATE", "\"seedArtistId\":" + seedItunes, "LABEL_MATE",
                seedArtist, null, null);
        assertOrigin(me, song(bigItunes), "LABEL_MATE", "\"seedArtistId\":" + seedItunes, null, null, null, null);

        review(fan, song(seedItunes), 9);
        long fanSong = song(IDS.incrementAndGet());
        review(fan, fanSong, 8);
        long myOwnSong = song(IDS.incrementAndGet());
        review(me, song(seedItunes), 10);
        review(me, myOwnSong, 10);
        assertOrigin(me, fanSong, "FAN_RATING", "\"seedArtistId\":" + seedItunes, "FAN_RATING", seedArtist, null,
                null);
        assertOrigin(me, myOwnSong, "FAN_RATING", "\"seedArtistId\":" + seedItunes, null, null, null, null);
        assertSeed(me, fanSong, "FAN_RATING", seedItunes, "SEED", seedArtist, "SEED");
        assertSeed(me, myOwnSong, "FAN_RATING", seedItunes, "SEED", null, null);
    }

    @Test
    void 하위_장르_출처는_시드와_같은_하위_장르를_가진_아티스트의_곡일_때만_저장한다() throws Exception {
        User me = user("dig-subgenre-origin");
        long seedItunes = IDS.incrementAndGet();
        long seedArtist = artist(seedItunes);
        long sameItunes = IDS.incrementAndGet();
        long otherItunes = IDS.incrementAndGet();
        subgenre(seedItunes, 1231);
        subgenre(seedItunes, 1249);
        subgenre(sameItunes, 1249);
        subgenre(otherItunes, 1242);

        assertSeed(me, song(sameItunes), "SUBGENRE_ARTIST", seedItunes, "DIG_SAVE", seedArtist, "DIG_SAVE");
        assertSeed(me, song(sameItunes), "SUBGENRE_ARTIST", seedItunes, "RATING", seedArtist, "RATING");
        long otherSong = song(otherItunes);
        assertOrigin(me, otherSong, "SUBGENRE_ARTIST", "\"seedArtistId\":" + seedItunes, null, null, null, null);
        assertSeed(me, otherSong, "SUBGENRE_ARTIST", seedItunes, "DIG_SAVE", null, null);
        // 시드 자신의 곡은 소개한 곡이 아님
        assertOrigin(me, song(seedItunes), "SUBGENRE_ARTIST", "\"seedArtistId\":" + seedItunes, null, null, null,
                null);
    }

    @Test
    void 시드_종류는_시드가_확인된_판단에만_남고_다시_판단하면_함께_바뀐다() throws Exception {
        User me = user("dig-seed-kind");
        long seedItunes = IDS.incrementAndGet();
        long seedArtist = artist(seedItunes);
        long similarItunes = IDS.incrementAndGet();
        long similarArtist = artist(similarItunes);
        jdbc.update("""
                INSERT INTO artist_similars (artist_id, position, similar_mbid, similar_name, score, similar_artist_id)
                VALUES (?, 1, ?, '비슷한 가수', 50, ?)
                """, seedArtist, "mbid-" + similarArtist, similarArtist);
        long labelItunes = IDS.incrementAndGet();
        label(seedArtist, "LABEL", "종류 레이블 " + seedItunes);
        label(artist(labelItunes), "LABEL", "종류 레이블 " + seedItunes);
        review(me, song(seedItunes), 9);

        long similarSong = song(similarItunes);
        assertSeed(me, similarSong, "SIMILAR_ARTIST", seedItunes, "DIG_SAVE", seedArtist, "DIG_SAVE");
        assertSeed(me, song(seedItunes), "KNOWN_ARTIST", seedItunes, "RATING", seedArtist, "RATING");
        assertSeed(me, song(labelItunes), "LABEL_MATE", seedItunes, "SEED", seedArtist, "SEED");
        // 예전 화면은 종류를 보내지 않음
        assertSeed(me, song(similarItunes), "SIMILAR_ARTIST", seedItunes, null, seedArtist, null);
        // 이어지지 않은 아티스트의 곡이라 시드를 인정하지 않음
        assertSeed(me, song(IDS.incrementAndGet()), "SIMILAR_ARTIST", seedItunes, "DIG_SAVE", null, null);
        // 시드가 없는 출처에 종류만 보낸 경우
        assertSeed(me, song(IDS.incrementAndGet()), "CHART", seedItunes, "DIG_SAVE", null, null);

        assertSeed(me, similarSong, "SIMILAR_ARTIST", seedItunes, "RATING", seedArtist, "RATING");
        // 담은 곡 목록의 [빼기]처럼 출처 없이 다시 판단
        judge(me, trackIdOf(similarSong), "{\"action\":\"SKIP\",\"source\":null}").andExpect(status().isOk());
        assertThat(feedback(me, similarSong)).containsEntry("source", null).containsEntry("seed_artist_id", null)
                .containsEntry("seed_kind", null);

        judge(me, trackIdOf(similarSong), "{\"action\":\"SKIP\",\"seedKind\":\"GUESS\"}")
                .andExpect(status().isBadRequest());
    }

    @Test
    void 같은_장르_출처는_시드와_장르가_맞을_때만_시드를_남기고_맞지_않아도_출처는_유지한다() throws Exception {
        User me = user("dig-genre-seed");
        long seedItunes = IDS.incrementAndGet();
        long seedArtist = artist(seedItunes);
        song(seedItunes, "Rock");
        song(seedItunes, "Korean Indie");

        // 카드를 고를 때처럼 같은 장르 묶음(기본 스토어의 Rock과 KR 스토어의 록)도 같은 장르
        assertSeed(me, song(IDS.incrementAndGet(), "록"), "GENRE_CATALOG", seedItunes, "DIG_SAVE", seedArtist,
                "DIG_SAVE");
        assertSeed(me, song(IDS.incrementAndGet(), "korean indie"), "GENRE_CATALOG", seedItunes, "SEED", seedArtist,
                "SEED");

        assertGenreWithoutSeed(me, song(IDS.incrementAndGet(), "Jazz"), "\"seedArtistId\":" + seedItunes);
        assertGenreWithoutSeed(me, song(IDS.incrementAndGet()), "\"seedArtistId\":" + seedItunes);
        assertGenreWithoutSeed(me, song(seedItunes, "Rock"), "\"seedArtistId\":" + seedItunes);
        assertGenreWithoutSeed(me, song(IDS.incrementAndGet(), "Rock"),
                "\"seedArtistId\":" + IDS.incrementAndGet());
        // 직접 고르기의 보충 카드
        assertGenreWithoutSeed(me, song(IDS.incrementAndGet(), "Rock"), "\"seedArtistId\":null");
    }

    @Test
    void 되돌리기는_판단만_지우고_나중에_듣기는_건드리지_않으며_평가는_막는다() throws Exception {
        User me = user("dig-undo");
        long saved = song(IDS.incrementAndGet());
        long skipped = song(IDS.incrementAndGet());
        long rated = song(IDS.incrementAndGet());
        review(me, rated, 9);
        jdbc.update("INSERT INTO listen_later (user_id, song_id, created_at) VALUES (?, ?, LOCALTIMESTAMP)",
                me.getId(), saved);
        judge(me, trackIdOf(saved), "{\"action\":\"SAVE\"}").andExpect(status().isOk());
        judge(me, trackIdOf(skipped), "{\"action\":\"SKIP\"}").andExpect(status().isOk());
        judge(me, trackIdOf(rated), "{\"action\":\"RATE\"}").andExpect(status().isOk());

        undo(me, trackIdOf(saved)).andExpect(status().isNoContent());
        undo(me, trackIdOf(skipped)).andExpect(status().isNoContent());
        undo(me, trackIdOf(rated))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.message").value("평가한 곡은 되돌릴 수 없습니다. 곡 화면에서 내 평가를 삭제해 주세요."));
        undo(me, trackIdOf(saved)).andExpect(status().isNoContent());
        undo(me, IDS.incrementAndGet()).andExpect(status().isNoContent());

        assertThat(feedbackCount(me, saved)).isZero();
        assertThat(listenLaterCount(me, saved)).isEqualTo(1);
        assertThat(feedbackCount(me, skipped)).isZero();
        assertThat(feedbackCount(me, rated)).isEqualTo(1);
    }

    @Test
    void 디깅한_곡은_마지막으로_담은_순으로_나오고_다시_넘긴_곡과_남의_곡은_빠진다() throws Exception {
        User me = user("dig-saved");
        User other = user("dig-saved-other");
        long first = song(IDS.incrementAndGet());
        long second = song(IDS.incrementAndGet());
        long skipped = song(IDS.incrementAndGet());
        long changed = song(IDS.incrementAndGet());
        long othersSong = song(IDS.incrementAndGet());
        judge(me, trackIdOf(first), "{\"action\":\"SAVE\"}").andExpect(status().isOk());
        judge(me, trackIdOf(second), "{\"action\":\"SAVE\"}").andExpect(status().isOk());
        judge(me, trackIdOf(skipped), "{\"action\":\"SKIP\"}").andExpect(status().isOk());
        judge(me, trackIdOf(changed), "{\"action\":\"SAVE\"}").andExpect(status().isOk());
        judge(me, trackIdOf(changed), "{\"action\":\"SKIP\"}").andExpect(status().isOk());
        judge(other, trackIdOf(othersSong), "{\"action\":\"SAVE\"}").andExpect(status().isOk());
        judge(me, trackIdOf(first), "{\"action\":\"SAVE\"}").andExpect(status().isOk());
        jdbc.update("INSERT INTO listen_later (user_id, song_id, created_at) VALUES (?, ?, LOCALTIMESTAMP)",
                me.getId(), second);

        saved(me, "")
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.totalElements").value(2))
                .andExpect(jsonPath("$.content[0].song.itunesTrackId").value(trackIdOf(first)))
                .andExpect(jsonPath("$.content[0].inListenLater").value(false))
                .andExpect(jsonPath("$.content[0].savedAt").isNotEmpty())
                .andExpect(jsonPath("$.content[1].song.itunesTrackId").value(trackIdOf(second)))
                .andExpect(jsonPath("$.content[1].inListenLater").value(true));
        saved(me, "?page=1&size=1")
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.content.length()").value(1))
                .andExpect(jsonPath("$.content[0].song.itunesTrackId").value(trackIdOf(second)));
        saved(me, "?page=5")
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.content.length()").value(0))
                .andExpect(jsonPath("$.totalElements").value(2));
    }

    @Test
    void 탈퇴하면_내_판단은_지워지고_남의_판단에서는_출처로만_빠진다() throws Exception {
        User leaver = userRepository.save(new User("dig-leaver-" + IDS.incrementAndGet(),
                passwordEncoder.encode("password-1")));
        createdUsers.add(leaver.getId());
        User follower = user("dig-follower");
        jdbc.update("INSERT INTO follows (follower_id, followee_id, created_at) VALUES (?, ?, LOCALTIMESTAMP)",
                follower.getId(), leaver.getId());
        long recommended = song(IDS.incrementAndGet());
        review(leaver, recommended, 9);
        judge(follower, trackIdOf(recommended),
                "{\"action\":\"SAVE\",\"source\":\"FRIEND_RATING\",\"viaUserId\":" + leaver.getId() + "}")
                .andExpect(status().isOk());
        long skipped = song(IDS.incrementAndGet());
        judge(leaver, trackIdOf(skipped), "{\"action\":\"SKIP\"}").andExpect(status().isOk());

        withdrawalService.withdraw(leaver.getId(), "password-1");

        assertThat(jdbc.queryForObject("SELECT COUNT(*) FROM dig_feedback WHERE user_id = ?", Integer.class,
                leaver.getId())).isZero();
        assertThat(feedback(follower, recommended))
                .containsEntry("action", "SAVE")
                .containsEntry("source", "FRIEND_RATING")
                .containsEntry("via_user_id", null);
    }

    // 보는 사람 기준 한 줄만. 출처 확인은 이 방향만 읽음
    private void neighbor(User user, User neighbor, int matchPercent) {
        jdbc.update("""
                INSERT INTO taste_neighbors (user_id, neighbor_id, overlap_count, gap_half, match_percent, rank_score,
                                             calculated_at)
                VALUES (?, ?, 8, 1.00, ?, ?, LOCALTIMESTAMP)
                """, user.getId(), neighbor.getId(), matchPercent, matchPercent * 0.6);
    }

    private void assertOrigin(User user, long songId, String source, String originField, String expectedSource,
            Long expectedSeedArtist, Long expectedViaUser, Long expectedViaList) throws Exception {
        judge(user, trackIdOf(songId), "{\"action\":\"SKIP\",\"source\":\"%s\",%s}".formatted(source, originField))
                .andExpect(status().isOk());
        Map<String, Object> row = feedback(user, songId);
        assertThat(row.get("source")).isEqualTo(expectedSource);
        assertThat(row.get("seed_artist_id")).isEqualTo(expectedSeedArtist);
        assertThat(row.get("via_user_id")).isEqualTo(expectedViaUser);
        assertThat(row.get("via_list_id")).isEqualTo(expectedViaList);
    }

    private void assertSeed(User user, long songId, String source, long seedItunesArtistId, String seedKind,
            Long expectedSeedArtist, String expectedSeedKind) throws Exception {
        String kind = seedKind == null ? "" : ",\"seedKind\":\"%s\"".formatted(seedKind);
        judge(user, trackIdOf(songId), "{\"action\":\"SAVE\",\"source\":\"%s\",\"seedArtistId\":%d%s}"
                .formatted(source, seedItunesArtistId, kind)).andExpect(status().isOk());
        Map<String, Object> row = feedback(user, songId);
        assertThat(row.get("seed_artist_id")).isEqualTo(expectedSeedArtist);
        assertThat(row.get("seed_kind")).isEqualTo(expectedSeedKind);
    }

    private void assertGenreWithoutSeed(User user, long songId, String seedField) throws Exception {
        judge(user, trackIdOf(songId), "{\"action\":\"SAVE\",\"source\":\"GENRE_CATALOG\",\"seedKind\":\"SEED\",%s}"
                .formatted(seedField)).andExpect(status().isOk());
        assertThat(feedback(user, songId)).containsEntry("source", "GENRE_CATALOG")
                .containsEntry("seed_artist_id", null).containsEntry("seed_kind", null);
    }

    private ResultActions judge(User user, long itunesTrackId, String body) throws Exception {
        return mockMvc.perform(put("/api/dig/feedback/" + itunesTrackId)
                .header("Authorization", "Bearer " + jwtUtil.createJwtToken(user.getId()))
                .contentType(MediaType.APPLICATION_JSON)
                .content(body));
    }

    private ResultActions saved(User user, String query) throws Exception {
        return mockMvc.perform(get("/api/dig/saved" + query)
                .header("Authorization", "Bearer " + jwtUtil.createJwtToken(user.getId())));
    }

    private ResultActions undo(User user, long itunesTrackId) throws Exception {
        return mockMvc.perform(delete("/api/dig/feedback/" + itunesTrackId)
                .header("Authorization", "Bearer " + jwtUtil.createJwtToken(user.getId())));
    }

    private Map<String, Object> feedback(User user, long songId) {
        List<Map<String, Object>> rows = jdbc.queryForList("""
                SELECT action, source, seed_artist_id, seed_kind, via_user_id, via_list_id, created_at, updated_at
                FROM dig_feedback WHERE user_id = ? AND song_id = ?
                """, user.getId(), songId);
        assertThat(rows).hasSize(1);
        return rows.get(0);
    }

    private int feedbackCount(User user, long songId) {
        return jdbc.queryForObject("SELECT COUNT(*) FROM dig_feedback WHERE user_id = ? AND song_id = ?",
                Integer.class, user.getId(), songId);
    }

    private int listenLaterCount(User user, long songId) {
        return jdbc.queryForObject("SELECT COUNT(*) FROM listen_later WHERE user_id = ? AND song_id = ?",
                Integer.class, user.getId(), songId);
    }

    private User user(String prefix) {
        User user = userRepository.save(new User(prefix + "-" + IDS.incrementAndGet(), "encoded"));
        createdUsers.add(user.getId());
        return user;
    }

    private long artist(long itunesArtistId) {
        return jdbc.queryForObject("INSERT INTO artists (itunes_artist_id, name) VALUES (?, ?) RETURNING id",
                Long.class, itunesArtistId, "가수 " + itunesArtistId);
    }

    private long song(long itunesArtistId) {
        return song(itunesArtistId, null);
    }

    private long song(long itunesArtistId, String genre) {
        return jdbc.queryForObject("""
                INSERT INTO songs (itunes_track_id, title, artist, itunes_artist_id, genre, release_year, like_count,
                                   average_rating, review_count)
                VALUES (?, ?, ?, ?, ?, 2020, 0, 0, 0) RETURNING id
                """, Long.class, IDS.incrementAndGet(), "곡 " + IDS.incrementAndGet(), "가수 " + itunesArtistId,
                itunesArtistId, genre);
    }

    private long trackIdOf(long songId) {
        return jdbc.queryForObject("SELECT itunes_track_id FROM songs WHERE id = ?", Long.class, songId);
    }

    private void similar(long artistId, long similarArtistId) {
        jdbc.update("""
                INSERT INTO artist_similars (artist_id, position, similar_mbid, similar_name, score, similar_artist_id)
                SELECT ?, COALESCE(MAX(position), 0) + 1, ?, '비슷한 가수', 50, ? FROM artist_similars WHERE artist_id = ?
                """, artistId, "mbid-" + similarArtistId, similarArtistId, artistId);
    }

    private void subgenre(long itunesArtistId, int subgenreId) {
        jdbc.update("INSERT INTO artist_subgenres (itunes_artist_id, subgenre_id, origin) VALUES (?, ?, 'FEED')",
                itunesArtistId, subgenreId);
    }

    private void label(long artistId, String kind, String normalized) {
        jdbc.update("INSERT INTO artist_labels (artist_id, kind, name, normalized) VALUES (?, ?, ?, ?)", artistId, kind,
                normalized, normalized);
    }

    private void review(User user, long songId, int ratingHalf) {
        jdbc.update("INSERT INTO reviews (user_id, song_id, rating_half, created_at, like_count) "
                + "VALUES (?, ?, ?, LOCALTIMESTAMP, 0)", user.getId(), songId, ratingHalf);
    }

    private long list(User owner, boolean isPrivate) {
        return jdbc.queryForObject("""
                INSERT INTO lists (user_id, title, is_private, created_at, updated_at)
                VALUES (?, '리스트', ?, LOCALTIMESTAMP, LOCALTIMESTAMP) RETURNING id
                """, Long.class, owner.getId(), isPrivate);
    }

    private void listItem(long listId, long songId) {
        jdbc.update("INSERT INTO list_items (list_id, position, song_id, created_at) VALUES (?, 1, ?, LOCALTIMESTAMP)",
                listId, songId);
    }
}
