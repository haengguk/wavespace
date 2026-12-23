package io.github.haengguk.wavespace.services.catalog;

import io.github.haengguk.wavespace.config.CatalogExpandProperties;
import io.github.haengguk.wavespace.config.WikimediaProperties;
import io.github.haengguk.wavespace.repositories.ArtistCandidateRepository;
import io.github.haengguk.wavespace.repositories.ArtistCandidateRepository.UnlinkedName;
import io.github.haengguk.wavespace.services.catalog.ArtistCandidateWriter.SimilarNamesSaved;
import io.github.haengguk.wavespace.services.catalog.SimilarNameResolver.Result;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.boot.context.properties.bind.Binder;
import org.springframework.boot.context.properties.source.MapConfigurationPropertySource;

import java.time.Clock;
import java.time.Duration;
import java.time.LocalDateTime;
import java.time.ZoneId;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.concurrent.atomic.AtomicInteger;
import java.util.stream.IntStream;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyInt;
import static org.mockito.ArgumentMatchers.anyList;
import static org.mockito.ArgumentMatchers.anyMap;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.verifyNoInteractions;
import static org.mockito.Mockito.when;

// 묻는 묶음과 읽은 시각 규칙 확인. 저장 결과는 ArtistCandidateCollectIntegrationTests에서 확인
class SimilarNameResolverTests {

    private static final ZoneId SEOUL = ZoneId.of("Asia/Seoul");
    private static final LocalDateTime NOW = LocalDateTime.of(2026, 12, 24, 2, 0);

    private final WikidataQueryClient wikidataClient = mock(WikidataQueryClient.class);
    private final ArtistCandidateRepository repository = mock(ArtistCandidateRepository.class);
    private final ArtistCandidateWriter writer = mock(ArtistCandidateWriter.class);
    private final List<Integer> batchSizes = new ArrayList<>();

    @BeforeEach
    void setUp() {
        when(wikidataClient.findAppleArtists(any())).thenAnswer(invocation -> {
            batchSizes.add(invocation.<List<String>>getArgument(0).size());
            return Map.of();
        });
        when(writer.saveSimilarNames(anyList(), anyMap(), any())).thenReturn(new SimilarNamesSaved(3, 1));
    }

    @Test
    void 이름을_200개씩_나눠_묻고_끝까지_물으면_읽은_시각을_남긴다() {
        names(450);

        Result result = resolver("tester/1.0").resolve(() -> true);

        assertThat(batchSizes).containsExactly(200, 200, 50);
        assertThat(result).isEqualTo(new Result(450, 9, 3, false));
        verify(repository).findUnlinkedNames(3, SimilarNameResolver.MAX_NAMES);
        verify(repository).markSourceChecked(SimilarNameResolver.SOURCE, NOW);
    }

    @Test
    void 시간이_다_되면_다음_묶음을_묻지_않고_읽은_시각도_남기지_않는다() {
        names(450);
        AtomicInteger remaining = new AtomicInteger(1);

        Result result = resolver("tester/1.0").resolve(() -> remaining.getAndDecrement() > 0);

        assertThat(result).isEqualTo(new Result(200, 3, 1, false));
        verify(repository, never()).markSourceChecked(anyString(), any());
    }

    @Test
    void 물어볼_이름이_없으면_읽은_시각을_남기지_않아_다음_실행에서_다시_본다() {
        names(0);

        assertThat(resolver("tester/1.0").resolve(() -> true)).isEqualTo(new Result(0, 0, 0, false));
        verify(repository, never()).markSourceChecked(anyString(), any());
    }

    @Test
    void 삼십일_안에는_다시_묻지_않는다() {
        names(1);
        when(repository.findSourceChecks()).thenReturn(Map.of(SimilarNameResolver.SOURCE, NOW.minusDays(30)));
        resolver("tester/1.0").resolve(() -> true);
        assertThat(batchSizes).isEmpty();

        when(repository.findSourceChecks())
                .thenReturn(Map.of(SimilarNameResolver.SOURCE, NOW.minusDays(30).minusSeconds(1)));
        resolver("tester/1.0").resolve(() -> true);
        assertThat(batchSizes).containsExactly(1);
    }

    @Test
    void 기준을_0으로_두거나_위키미디어_설정이_없으면_아무것도_하지_않는다() {
        names(1);

        resolver("tester/1.0", "app.catalog.expand.similar-min-mentions", "0").resolve(() -> true);
        resolver("").resolve(() -> true);

        verify(repository, never()).findUnlinkedNames(anyInt(), anyInt());
        verifyNoInteractions(wikidataClient);
    }

    private void names(int count) {
        when(repository.findUnlinkedNames(anyInt(), eq(SimilarNameResolver.MAX_NAMES)))
                .thenReturn(IntStream.range(0, count).mapToObj(i -> new UnlinkedName("mbid-" + i, "팀 " + i)).toList());
    }

    private SimilarNameResolver resolver(String userAgent, String... override) {
        Binder binder = new Binder(new MapConfigurationPropertySource(override.length == 0
                ? Map.of("app.wikimedia.user-agent", userAgent)
                : Map.of("app.wikimedia.user-agent", userAgent, override[0], override[1])));
        return new SimilarNameResolver(wikidataClient, repository, writer,
                new ThrottledCaller("테스트", Duration.ZERO, Duration.ZERO, 0, Duration.ZERO),
                binder.bindOrCreate("app.wikimedia", WikimediaProperties.class),
                binder.bindOrCreate("app.catalog.expand", CatalogExpandProperties.class),
                Clock.fixed(NOW.atZone(SEOUL).toInstant(), SEOUL));
    }
}
