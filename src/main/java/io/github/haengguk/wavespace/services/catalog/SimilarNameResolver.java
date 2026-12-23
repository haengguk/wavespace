package io.github.haengguk.wavespace.services.catalog;

import io.github.haengguk.wavespace.config.CatalogConfig;
import io.github.haengguk.wavespace.config.CatalogExpandProperties;
import io.github.haengguk.wavespace.config.WikimediaProperties;
import io.github.haengguk.wavespace.repositories.ArtistCandidateRepository;
import io.github.haengguk.wavespace.repositories.ArtistCandidateRepository.UnlinkedName;
import io.github.haengguk.wavespace.services.catalog.ArtistCandidateWriter.SimilarNamesSaved;
import io.github.haengguk.wavespace.services.catalog.WikidataQueryClient.AppleArtist;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.annotation.Qualifier;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Propagation;
import org.springframework.transaction.annotation.Transactional;

import java.time.Clock;
import java.time.Duration;
import java.time.LocalDateTime;
import java.util.List;
import java.util.Map;
import java.util.function.BooleanSupplier;

// 비슷한 아티스트 목록에 이름만 있는 팀의 iTunes ID를 위키데이터에서 찾아 후보로 넣음.
// 채우면 그 이름이 나온 목록의 빈 연결도 함께 이어지므로 여러 목록에 나온 이름부터 확인
@Slf4j
@Service
public class SimilarNameResolver {

    static final String SOURCE = "SIMILAR_NAMES";
    static final Duration INTERVAL = Duration.ofDays(30);
    static final int MAX_NAMES = 2_000;

    // asked: 물어본 이름, added: 새 후보, mbidsFilled: MusicBrainz ID를 채운 등록된 아티스트
    public record Result(int asked, int added, int mbidsFilled, boolean interrupted) {
    }

    private final WikidataQueryClient wikidataClient;
    private final ArtistCandidateRepository repository;
    private final ArtistCandidateWriter writer;
    private final ThrottledCaller wikimediaCaller;
    private final WikimediaProperties wikimediaProperties;
    private final CatalogExpandProperties properties;
    private final Clock clock;

    public SimilarNameResolver(WikidataQueryClient wikidataClient, ArtistCandidateRepository repository,
            ArtistCandidateWriter writer, @Qualifier(CatalogConfig.WIKIMEDIA_CALLER) ThrottledCaller wikimediaCaller,
            WikimediaProperties wikimediaProperties, CatalogExpandProperties properties, Clock clock) {
        this.wikidataClient = wikidataClient;
        this.repository = repository;
        this.writer = writer;
        this.wikimediaCaller = wikimediaCaller;
        this.wikimediaProperties = wikimediaProperties;
        this.properties = properties;
        this.clock = clock;
    }

    // 끝까지 물었을 때만 읽은 시각을 남김. 도중에 멈추면 다음 실행이 아직 후보가 아닌 이름부터 다시 물음
    @Transactional(propagation = Propagation.NEVER)
    public Result resolve(BooleanSupplier mayCall) {
        // 물어볼 이름이 없을 때 시각을 남기면 유사 연결이 생긴 뒤에도 한 달을 기다림
        List<UnlinkedName> names = due()
                ? repository.findUnlinkedNames(properties.similarMinMentions(), MAX_NAMES) : List.of();
        if (names.isEmpty()) {
            return new Result(0, 0, 0, false);
        }
        int asked = 0;
        int added = 0;
        int mbidsFilled = 0;
        boolean interrupted = false;
        while (asked < names.size() && mayCall.getAsBoolean()) {
            List<UnlinkedName> batch = names.subList(asked,
                    Math.min(asked + WikidataQueryClient.MAX_MBIDS, names.size()));
            try {
                Map<String, AppleArtist> found = wikimediaCaller.call(() -> wikidataClient.findAppleArtists(
                        batch.stream().map(UnlinkedName::musicbrainzId).toList()));
                SimilarNamesSaved saved = writer.saveSimilarNames(batch, found, now());
                added += saved.added();
                mbidsFilled += saved.mbidsFilled();
                asked += batch.size();
            } catch (RuntimeException e) {
                // 예외 메시지에 요청 주소가 담길 수 있어 종류만 기록
                log.warn("이름만 있는 팀의 iTunes ID 조회 실패, 다음 실행에서 다시 묻습니다: {}", e.getClass().getSimpleName());
                interrupted = true;
                break;
            }
        }
        if (asked == names.size()) {
            repository.markSourceChecked(SOURCE, now());
        }
        log.info("이름만 있는 팀 확인: {}개 중 {}개를 물어 새 후보 {}명, 등록된 아티스트의 MBID {}개", names.size(), asked,
                added, mbidsFilled);
        return new Result(asked, added, mbidsFilled, interrupted);
    }

    private boolean due() {
        if (properties.similarMinMentions() == 0 || !wikimediaProperties.configured()) {
            return false;
        }
        LocalDateTime checkedAt = repository.findSourceChecks().get(SOURCE);
        return checkedAt == null || checkedAt.isBefore(now().minus(INTERVAL));
    }

    private LocalDateTime now() {
        return LocalDateTime.now(clock);
    }
}
