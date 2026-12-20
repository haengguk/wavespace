package io.github.haengguk.wavespace.services.catalog;

import io.github.haengguk.wavespace.config.DigPoolProperties;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.Test;
import org.mockito.InOrder;

import java.math.BigDecimal;
import java.time.Duration;
import java.util.List;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.TimeUnit;
import java.util.concurrent.atomic.AtomicBoolean;
import java.util.function.BooleanSupplier;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyLong;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.after;
import static org.mockito.Mockito.doAnswer;
import static org.mockito.Mockito.doThrow;
import static org.mockito.Mockito.inOrder;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.timeout;
import static org.mockito.Mockito.times;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

class ArtistDigTrackOnDemandServiceTests {

    private static final long WAIT = 2_000;
    private static final long BLOCKER = 1L;

    private final ArtistDigTrackSyncService syncService = mock(ArtistDigTrackSyncService.class);
    private final CountDownLatch blockerStarted = new CountDownLatch(1);
    private final CountDownLatch release = new CountDownLatch(1);
    private ArtistDigTrackOnDemandService onDemand;

    @AfterEach
    void tearDown() {
        release.countDown();
        if (onDemand != null) {
            onDemand.shutdown();
        }
    }

    @Test
    void 별점_4점_이상이면_뒷줄에_넣고_미만이면_무시한다() {
        onDemand = new ArtistDigTrackOnDemandService(syncService, properties(true, 20));

        assertThat(onDemand.requestForRating(11L, "낮은 가수", new BigDecimal("3.5"))).isFalse();
        assertThat(onDemand.requestForRating(12L, "높은 가수", new BigDecimal("4.0"))).isTrue();

        verify(syncService, timeout(WAIT)).collectInBackground(eq(12L), eq("높은 가수"), any());
        verify(syncService, after(200).never()).collectInBackground(eq(11L), anyString(), any());
        verify(syncService, never()).collectForSeed(anyLong(), anyString());
    }

    @Test
    void 같은_아티스트는_같은_줄에서_쿨다운_안에_다시_수집하지_않는다() {
        onDemand = new ArtistDigTrackOnDemandService(syncService, properties(true, 20));

        assertThat(onDemand.request(21L, "앞줄 가수")).isTrue();
        assertThat(onDemand.requestInBackground(22L, "뒷줄 가수")).isTrue();
        verify(syncService, timeout(WAIT)).collectForSeed(21L, "앞줄 가수");
        verify(syncService, timeout(WAIT)).collectInBackground(eq(22L), eq("뒷줄 가수"), any());
        awaitIdle();

        assertThat(onDemand.request(21L, "앞줄 가수")).isFalse();
        assertThat(onDemand.requestInBackground(22L, "뒷줄 가수")).isFalse();
    }

    @Test
    void 꺼져_있거나_아티스트를_모르면_요청하지_않는다() {
        onDemand = new ArtistDigTrackOnDemandService(syncService, properties(false, 20));
        assertThat(onDemand.requestForRating(31L, "가수", new BigDecimal("5.0"))).isFalse();
        assertThat(onDemand.request(31L, "가수")).isFalse();

        ArtistDigTrackOnDemandService enabled = new ArtistDigTrackOnDemandService(syncService, properties(true, 20));
        try {
            assertThat(enabled.requestForRating(null, "가수", new BigDecimal("5.0"))).isFalse();
            assertThat(enabled.request(null, "가수")).isFalse();
        } finally {
            enabled.shutdown();
        }
        verify(syncService, after(200).never()).collectForSeed(any(), any());
        verify(syncService, never()).collectInBackground(any(), any(), any());
    }

    @Test
    void 앞줄을_들어온_순서대로_먼저_처리하고_뒷줄은_최근_것부터_처리한다() throws Exception {
        blockWorker(20);
        onDemand.requestInBackground(41L, "먼저 담은 가수");
        onDemand.requestInBackground(42L, "나중에 담은 가수");
        onDemand.requestInBackground(43L, "마지막에 담은 가수");
        // 다시 담으면 가장 최근으로
        onDemand.requestInBackground(41L, "먼저 담은 가수");
        onDemand.request(44L, "화면에서 연 가수");
        onDemand.request(45L, "다음에 연 가수", List.of(450L));
        release.countDown();

        InOrder order = inOrder(syncService);
        order.verify(syncService, timeout(WAIT)).collectForSeed(44L, "화면에서 연 가수");
        order.verify(syncService, timeout(WAIT)).collectForSeed(45L, "다음에 연 가수", List.of(450L));
        order.verify(syncService, timeout(WAIT)).collectInBackground(eq(41L), anyString(), any());
        order.verify(syncService, timeout(WAIT)).collectInBackground(eq(43L), anyString(), any());
        order.verify(syncService, timeout(WAIT)).collectInBackground(eq(42L), anyString(), any());
    }

    @Test
    void 뒷줄에서_기다리던_아티스트를_화면에서_열면_앞줄로_옮겨_이웃까지_모은다() throws Exception {
        blockWorker(20);
        onDemand.requestInBackground(51L, "담은 가수");
        onDemand.requestInBackground(52L, "다른 가수");

        assertThat(onDemand.request(51L, "담은 가수", List.of(510L))).isTrue();
        release.countDown();

        InOrder order = inOrder(syncService);
        order.verify(syncService, timeout(WAIT)).collectForSeed(51L, "담은 가수", List.of(510L));
        order.verify(syncService, timeout(WAIT)).collectInBackground(eq(52L), anyString(), any());
        verify(syncService, after(200).never()).collectInBackground(eq(51L), anyString(), any());
    }

    @Test
    void 뒷줄이_넘치면_가장_오래된_아티스트를_빼고_그_아티스트는_바로_다시_요청할_수_있다() throws Exception {
        blockWorker(2);
        onDemand.requestInBackground(61L, "가장 오래된 가수");
        onDemand.requestInBackground(62L, "가수 2");
        onDemand.requestInBackground(63L, "가수 3");

        // 61이 빠지며 요청 기록도 지워져 다시 들어가고, 이번에는 62가 빠짐
        assertThat(onDemand.requestInBackground(61L, "가장 오래된 가수")).isTrue();
        release.countDown();

        InOrder order = inOrder(syncService);
        order.verify(syncService, timeout(WAIT)).collectInBackground(eq(61L), anyString(), any());
        order.verify(syncService, timeout(WAIT)).collectInBackground(eq(63L), anyString(), any());
        verify(syncService, after(200).never()).collectInBackground(eq(62L), anyString(), any());
    }

    @Test
    void 뒷줄에서_막_모은_아티스트도_화면에서_열면_받아들이고_반대로는_받아들이지_않는다() {
        onDemand = new ArtistDigTrackOnDemandService(syncService, properties(true, 20));
        onDemand.requestInBackground(71L, "담은 가수");
        verify(syncService, timeout(WAIT)).collectInBackground(eq(71L), anyString(), any());
        awaitIdle();

        assertThat(onDemand.request(71L, "담은 가수")).isTrue();
        verify(syncService, timeout(WAIT)).collectForSeed(71L, "담은 가수");

        onDemand.request(72L, "화면에서 연 가수");
        verify(syncService, timeout(WAIT)).collectForSeed(72L, "화면에서 연 가수");
        awaitIdle();
        assertThat(onDemand.requestInBackground(72L, "화면에서 연 가수")).isFalse();
    }

    @Test
    void 앞줄_수집이_실패해도_화면이_되묻는_동안_다시_수집하지_않는다() {
        doThrow(new IllegalStateException("조회 실패")).when(syncService).collectForSeed(81L, "가수");
        onDemand = new ArtistDigTrackOnDemandService(syncService, properties(true, 20));

        assertThat(onDemand.request(81L, "가수")).isTrue();
        verify(syncService, timeout(WAIT)).collectForSeed(81L, "가수");
        awaitIdle();

        assertThat(onDemand.request(81L, "가수")).isFalse();
    }

    @Test
    void 뒷줄이_처리하는_중인_아티스트를_화면에서_열면_서두르게_하고_앞줄이_한_번만_이어서_모은다() throws Exception {
        onDemand = new ArtistDigTrackOnDemandService(syncService, properties(true, 20));
        AtomicBoolean hurried = new AtomicBoolean();
        when(syncService.collectInBackground(eq(BLOCKER), anyString(), any())).thenAnswer(invocation -> {
            BooleanSupplier frontWaiting = invocation.getArgument(2);
            blockerStarted.countDown();
            release.await(5, TimeUnit.SECONDS);
            hurried.set(frontWaiting.getAsBoolean());
            return frontWaiting.getAsBoolean();
        });
        onDemand.requestInBackground(BLOCKER, "처리 중인 가수");
        assertThat(blockerStarted.await(2, TimeUnit.SECONDS)).isTrue();

        assertThat(onDemand.request(BLOCKER, "처리 중인 가수", List.of(10L))).isTrue();
        // 화면이 되물어도 한 번만 들어감
        assertThat(onDemand.request(BLOCKER, "처리 중인 가수", List.of(10L))).isTrue();
        release.countDown();

        verify(syncService, timeout(WAIT)).collectForSeed(BLOCKER, "처리 중인 가수", List.of(10L));
        awaitIdle();
        assertThat(hurried).isTrue();
        // 비켜 준 뒷줄 작업은 앞줄이 대신하므로 다시 돌지 않음
        verify(syncService, times(1)).collectInBackground(eq(BLOCKER), anyString(), any());
        verify(syncService, times(1)).collectForSeed(BLOCKER, "처리 중인 가수", List.of(10L));
        // 뒷줄이 이미 모으는 대표곡을 겹쳐 모으지 않음
        verify(syncService, never()).collectFirstTracks(BLOCKER, "처리 중인 가수");
    }

    @Test
    void 뒷줄_작업은_앞줄이_기다리는지_알_수_있고_비켜_주면_앞줄이_끝난_뒤_가장_먼저_이어_간다() throws Exception {
        onDemand = new ArtistDigTrackOnDemandService(syncService, properties(true, 20));
        doAnswer(invocation -> {
            BooleanSupplier frontWaiting = invocation.getArgument(2);
            assertThat(frontWaiting.getAsBoolean()).isFalse();
            blockerStarted.countDown();
            assertThat(release.await(5, TimeUnit.SECONDS)).isTrue();
            return frontWaiting.getAsBoolean();
        }).doReturn(false).when(syncService).collectInBackground(eq(91L), anyString(), any());
        onDemand.requestInBackground(91L, "비켜 줄 가수");
        assertThat(blockerStarted.await(2, TimeUnit.SECONDS)).isTrue();
        onDemand.requestInBackground(92L, "뒤에 온 가수");
        onDemand.request(93L, "화면에서 연 가수");
        release.countDown();

        InOrder order = inOrder(syncService);
        order.verify(syncService, timeout(WAIT)).collectInBackground(eq(91L), anyString(), any());
        order.verify(syncService, timeout(WAIT)).collectForSeed(93L, "화면에서 연 가수");
        order.verify(syncService, timeout(WAIT)).collectInBackground(eq(91L), anyString(), any());
        order.verify(syncService, timeout(WAIT)).collectInBackground(eq(92L), anyString(), any());
    }

    @Test
    void 앞사람의_긴_수집이_끝나지_않아도_뒷사람의_대표곡은_바로_모으고_나머지는_차례를_지킨다() throws Exception {
        onDemand = new ArtistDigTrackOnDemandService(syncService, properties(true, 20));
        doAnswer(invocation -> {
            blockerStarted.countDown();
            return release.await(5, TimeUnit.SECONDS);
        }).when(syncService).collectForSeed(101L, "먼저 온 가수");
        onDemand.request(101L, "먼저 온 가수");
        assertThat(blockerStarted.await(2, TimeUnit.SECONDS)).isTrue();

        assertThat(onDemand.request(102L, "나중에 온 가수")).isTrue();

        verify(syncService, timeout(WAIT)).collectFirstTracks(102L, "나중에 온 가수");
        verify(syncService, after(200).never()).collectForSeed(102L, "나중에 온 가수");
        // 첫 카드 준비가 끝나 앞줄에서 기다리는 동안에도 화면이 되물으면 다시 넣지 않음
        assertThat(onDemand.request(102L, "나중에 온 가수")).isTrue();
        release.countDown();
        verify(syncService, timeout(WAIT)).collectForSeed(102L, "나중에 온 가수");
        verify(syncService, times(1)).collectFirstTracks(102L, "나중에 온 가수");
    }

    @Test
    void 첫_카드를_준비하는_동안에는_뒷줄을_새로_시작하지_않는다() throws Exception {
        onDemand = new ArtistDigTrackOnDemandService(syncService, properties(true, 20));
        doAnswer(invocation -> {
            blockerStarted.countDown();
            return release.await(5, TimeUnit.SECONDS);
        }).when(syncService).collectFirstTracks(111L, "화면에서 연 가수");
        onDemand.request(111L, "화면에서 연 가수");
        assertThat(blockerStarted.await(2, TimeUnit.SECONDS)).isTrue();

        assertThat(onDemand.requestInBackground(112L, "담은 가수")).isTrue();

        verify(syncService, after(200).never()).collectInBackground(eq(112L), anyString(), any());
        release.countDown();
        InOrder order = inOrder(syncService);
        order.verify(syncService, timeout(WAIT)).collectForSeed(111L, "화면에서 연 가수");
        order.verify(syncService, timeout(WAIT)).collectInBackground(eq(112L), anyString(), any());
    }

    @Test
    void 첫_카드_준비가_실패해도_앞줄이_이어서_모은다() {
        doThrow(new IllegalStateException("조회 실패")).when(syncService).collectFirstTracks(121L, "가수");
        onDemand = new ArtistDigTrackOnDemandService(syncService, properties(true, 20));

        assertThat(onDemand.request(121L, "가수")).isTrue();

        verify(syncService, timeout(WAIT)).collectForSeed(121L, "가수");
    }

    // 작업자를 뒷줄 작업 하나로 붙잡아 둔 채 줄을 세우기
    private void blockWorker(int backgroundCapacity) throws InterruptedException {
        onDemand = new ArtistDigTrackOnDemandService(syncService, properties(true, backgroundCapacity));
        when(syncService.collectInBackground(eq(BLOCKER), anyString(), any())).thenAnswer(invocation -> {
            blockerStarted.countDown();
            release.await(5, TimeUnit.SECONDS);
            return false;
        });
        onDemand.requestInBackground(BLOCKER, "처리 중인 가수");
        assertThat(blockerStarted.await(2, TimeUnit.SECONDS)).isTrue();
    }

    // 앞선 작업이 처리 중 표시까지 지운 뒤에 다음 단계를 보려고 작업 하나를 더 흘려보냄
    private void awaitIdle() {
        long marker = System.nanoTime();
        onDemand.requestInBackground(marker, "표시");
        verify(syncService, timeout(WAIT)).collectInBackground(eq(marker), anyString(), any());
    }

    private static DigPoolProperties properties(boolean onDemandEnabled, int backgroundCapacity) {
        return new DigPoolProperties("0 15 5 * * *", 30, 30, 10, 10, 60, Duration.ofDays(30), Duration.ofDays(14),
                onDemandEnabled, Duration.ofMinutes(10), 100, 100, true, Duration.ofSeconds(6), backgroundCapacity);
    }
}
