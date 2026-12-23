package io.github.haengguk.wavespace.services.catalog;

import io.github.haengguk.wavespace.config.CatalogConfig;
import io.github.haengguk.wavespace.config.CatalogExpandProperties;
import io.github.haengguk.wavespace.config.WikimediaProperties;
import io.github.haengguk.wavespace.models.AppleSubgenre;
import io.github.haengguk.wavespace.repositories.ArtistCandidateRepository;
import io.github.haengguk.wavespace.services.catalog.AppleGenreFeedClient.FeedArtist;
import io.github.haengguk.wavespace.services.catalog.WikidataQueryClient.KoreanArtist;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.annotation.Qualifier;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Propagation;
import org.springframework.transaction.annotation.Transactional;

import java.time.Clock;
import java.time.Duration;
import java.time.LocalDateTime;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.Comparator;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.function.BooleanSupplier;

// 자동으로 모을 아티스트 후보 수집. 직접 고른 명단, 하위 장르 인기곡 피드, 위키데이터의 한국 아티스트를 읽어
// 판단할 차례를 기다리게 함
@Slf4j
@Service
public class ArtistCandidateCollector {

    static final String WIKIDATA_SOURCE = "WIKIDATA";
    static final Duration WIKIDATA_INTERVAL = Duration.ofDays(30);

    private static final String DEFAULT_STORE = "us";
    // 한국 스토어 피드는 비어 있고, 일본 스토어는 한국 장르와 J-Pop에 미국과 다른 아티스트가 나옴
    private static final String JAPAN_STORE = "jp";
    // 국내에서 많이 듣는데 장르 목록의 끝이라, 모을 아티스트가 상한에 먼저 이르면 빠지던 장르. 피드도 대표곡도 먼저 모음
    static final AppleSubgenre PRIORITY_SUBGENRE = AppleSubgenre.J_POP;
    private static final List<Feed> FEEDS = feeds();

    record Feed(String store, AppleSubgenre subgenre) {

        String source() {
            return "FEED_%s_%d".formatted(store.toUpperCase(Locale.ROOT), subgenre.getId());
        }
    }

    // feedsLeft: 이번에 읽으려 했지만 시간이나 조회 실패로 남은 피드 수
    public record Result(int feedsRead, int feedsLeft, int added, boolean interrupted) {
    }

    private final AppleGenreFeedClient feedClient;
    private final WikidataQueryClient wikidataClient;
    private final PickedArtists pickedArtists;
    private final ArtistCandidateRepository repository;
    private final ArtistCandidateWriter writer;
    private final ThrottledCaller itunesCaller;
    private final ThrottledCaller wikimediaCaller;
    private final WikimediaProperties wikimediaProperties;
    private final CatalogExpandProperties properties;
    private final Clock clock;

    public ArtistCandidateCollector(AppleGenreFeedClient feedClient, WikidataQueryClient wikidataClient,
            PickedArtists pickedArtists, ArtistCandidateRepository repository, ArtistCandidateWriter writer,
            @Qualifier(CatalogConfig.ITUNES_BATCH_CALLER) ThrottledCaller itunesCaller,
            @Qualifier(CatalogConfig.WIKIMEDIA_CALLER) ThrottledCaller wikimediaCaller,
            WikimediaProperties wikimediaProperties, CatalogExpandProperties properties, Clock clock) {
        this.feedClient = feedClient;
        this.wikidataClient = wikidataClient;
        this.pickedArtists = pickedArtists;
        this.repository = repository;
        this.writer = writer;
        this.itunesCaller = itunesCaller;
        this.wikimediaCaller = wikimediaCaller;
        this.wikimediaProperties = wikimediaProperties;
        this.properties = properties;
        this.clock = clock;
    }

    // 피드와 위키데이터는 서로의 실패와 관계없이 진행. mayCall이 거짓이면 그 뒤의 외부 호출을 시작하지 않음
    @Transactional(propagation = Propagation.NEVER)
    public Result collect(BooleanSupplier mayCall) {
        Map<String, LocalDateTime> checks = repository.findSourceChecks();
        List<Feed> due = dueFeeds(checks, properties.feedsPerRun());
        int read = 0;
        int added = writer.savePicked(pickedArtists.artists(), now());
        boolean interrupted = false;
        for (Feed feed : due) {
            if (!mayCall.getAsBoolean()) {
                break;
            }
            try {
                List<FeedArtist> artists = itunesCaller.call(
                        () -> feedClient.fetchTopArtists(feed.store(), feed.subgenre().getId()));
                added += writer.saveFeed(feed.source(), feed.subgenre(), artists, now());
                read++;
            } catch (RuntimeException e) {
                // 예외 메시지에 요청 주소가 담길 수 있어 종류만 기록
                log.warn("하위 장르 피드 {} 조회 실패, 남은 피드는 다음 실행에서 읽습니다: {}", feed.source(),
                        e.getClass().getSimpleName());
                // 같은 피드만 계속 실패해도 다음 실행이 그 자리에서 멈추지 않도록 읽은 것으로 보고 맨 뒤로
                repository.markSourceChecked(feed.source(), now());
                interrupted = true;
                break;
            }
        }
        if (wikidataDue(checks.get(WIKIDATA_SOURCE)) && mayCall.getAsBoolean()) {
            try {
                List<KoreanArtist> artists = wikimediaCaller.call(wikidataClient::findKoreanArtists);
                added += writer.saveKoreanArtists(WIKIDATA_SOURCE, artists, now());
            } catch (RuntimeException e) {
                log.warn("위키데이터 한국 아티스트 조회 실패, 다음 실행에서 다시 읽습니다: {}", e.getClass().getSimpleName());
                interrupted = true;
            }
        }
        log.info("아티스트 후보 수집 완료: 피드 {}개, 새 후보 {}명", read, added);
        return new Result(read, due.size() - read, added, interrupted);
    }

    private boolean wikidataDue(LocalDateTime checkedAt) {
        return wikimediaProperties.configured()
                && (checkedAt == null || checkedAt.isBefore(now().minus(WIKIDATA_INTERVAL)));
    }

    // 한 번도 읽지 않은 피드, 그다음 읽은 지 오래된 피드부터. 하루에 여러 번 실행해도 이어서 나아감
    static List<Feed> dueFeeds(Map<String, LocalDateTime> checks, int limit) {
        return FEEDS.stream()
                .sorted(Comparator.comparing(feed -> checks.get(feed.source()),
                        Comparator.nullsFirst(Comparator.naturalOrder())))
                .limit(limit)
                .toList();
    }

    private LocalDateTime now() {
        return LocalDateTime.now(clock);
    }

    // 한국 장르와 J-Pop을 앞에 둬 첫 실행부터 후보가 생기게 함
    private static List<Feed> feeds() {
        List<AppleSubgenre> korean = Arrays.stream(AppleSubgenre.values()).filter(AppleSubgenre::isKorean).toList();
        List<Feed> feeds = new ArrayList<>();
        korean.forEach(subgenre -> feeds.add(new Feed(DEFAULT_STORE, subgenre)));
        korean.forEach(subgenre -> feeds.add(new Feed(JAPAN_STORE, subgenre)));
        feeds.add(new Feed(DEFAULT_STORE, PRIORITY_SUBGENRE));
        feeds.add(new Feed(JAPAN_STORE, PRIORITY_SUBGENRE));
        Arrays.stream(AppleSubgenre.values())
                .filter(subgenre -> !subgenre.isKorean() && subgenre != PRIORITY_SUBGENRE)
                .forEach(subgenre -> feeds.add(new Feed(DEFAULT_STORE, subgenre)));
        return List.copyOf(feeds);
    }
}
