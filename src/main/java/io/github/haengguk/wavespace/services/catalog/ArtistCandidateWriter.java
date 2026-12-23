package io.github.haengguk.wavespace.services.catalog;

import io.github.haengguk.wavespace.models.AppleSubgenre;
import io.github.haengguk.wavespace.models.Artist;
import io.github.haengguk.wavespace.models.ArtistCandidateOrigin;
import io.github.haengguk.wavespace.models.MbidSource;
import io.github.haengguk.wavespace.models.Song;
import io.github.haengguk.wavespace.models.SubgenreOrigin;
import io.github.haengguk.wavespace.repositories.ArtistCandidateRepository;
import io.github.haengguk.wavespace.repositories.ArtistCandidateRepository.DueCandidate;
import io.github.haengguk.wavespace.repositories.ArtistCandidateRepository.NewCandidate;
import io.github.haengguk.wavespace.repositories.ArtistCandidateRepository.UnlinkedName;
import io.github.haengguk.wavespace.repositories.ArtistRepository;
import io.github.haengguk.wavespace.services.catalog.AppleGenreFeedClient.FeedArtist;
import io.github.haengguk.wavespace.services.catalog.PickedArtists.PickedArtist;
import io.github.haengguk.wavespace.services.catalog.WikidataQueryClient.AppleArtist;
import io.github.haengguk.wavespace.services.catalog.WikidataQueryClient.KoreanArtist;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.LocalDateTime;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.function.Function;
import java.util.stream.Collectors;

// 후보 출처 하나의 결과와 통과한 후보의 등록을 짧은 트랜잭션으로 반영.
// 출처를 읽은 시각도 함께 남겨 저장하지 못한 출처는 다시 읽게 함
@Service
public class ArtistCandidateWriter {

    // artists.name 길이
    private static final int NAME_LIMIT = 255;

    public record Accepted(Long artistId, int tracks) {
    }

    public record SimilarNamesSaved(int added, int mbidsFilled) {
    }

    private final ArtistCandidateRepository repository;
    private final CandidateScreening screening;
    private final ArtistRegistrar registrar;
    private final ArtistRepository artistRepository;
    private final ArtistDigTrackWriter trackWriter;

    public ArtistCandidateWriter(ArtistCandidateRepository repository, CandidateScreening screening,
            ArtistRegistrar registrar, ArtistRepository artistRepository, ArtistDigTrackWriter trackWriter) {
        this.repository = repository;
        this.screening = screening;
        this.registrar = registrar;
        this.artistRepository = artistRepository;
        this.trackWriter = trackWriter;
    }

    // 하위 장르는 이미 등록된 아티스트에게도 남김. 반환값은 새로 알게 된 후보 수
    @Transactional
    public int saveFeed(String source, AppleSubgenre subgenre, List<FeedArtist> artists, LocalDateTime readAt) {
        int added = save(artists.stream()
                .map(artist -> candidate(artist.itunesArtistId(), artist.name(), ArtistCandidateOrigin.GENRE_FEED,
                        subgenre.isKorean(), null))
                .toList(), readAt);
        repository.addSubgenres(artists.stream().map(FeedArtist::itunesArtistId).toList(),
                List.of(subgenre.getId()), SubgenreOrigin.FEED);
        repository.markSourceChecked(source, readAt);
        return added;
    }

    @Transactional
    public int saveKoreanArtists(String source, List<KoreanArtist> artists, LocalDateTime readAt) {
        int added = save(artists.stream()
                .map(artist -> candidate(artist.itunesArtistId(), artist.name(), ArtistCandidateOrigin.WIKIDATA, true,
                        artist.musicbrainzId()))
                .toList(), readAt);
        repository.markSourceChecked(source, readAt);
        return added;
    }

    // 저장소의 명단이라 읽은 시각을 남기지 않고 실행할 때마다 아직 모르는 팀만 넣음.
    // 명단에 오르기 전에 이름·장르로 거른 후보는 줄 맨 뒤에서 상한에 걸리지 않게 되살림
    @Transactional
    public int savePicked(List<PickedArtist> artists, LocalDateTime foundAt) {
        repository.reopenFiltered(artists.stream().map(PickedArtist::itunesArtistId).toList());
        return save(artists.stream()
                .map(artist -> candidate(artist.itunesArtistId(), artist.name(), ArtistCandidateOrigin.PICKED,
                        artist.domestic(), null))
                .toList(), foundAt);
    }

    // 이름만 있던 팀을 iTunes ID로 찾은 결과. 이미 등록된 아티스트는 이름이 같을 때만 MBID를 채워 빈 연결이 이어지게 하고,
    // K-Pop은 더 늘리지 않으므로 한국 아티스트는 이미 아는 후보에 MBID만 보탬
    @Transactional
    public SimilarNamesSaved saveSimilarNames(List<UnlinkedName> names, Map<String, AppleArtist> found,
            LocalDateTime foundAt) {
        Map<Long, Artist> registered = artistRepository.findByItunesArtistIdIn(
                        found.values().stream().map(AppleArtist::itunesArtistId).toList()).stream()
                .collect(Collectors.toMap(Artist::getItunesArtistId, Function.identity()));
        List<NewCandidate> candidates = new ArrayList<>();
        int mbidsFilled = 0;
        for (UnlinkedName name : names) {
            AppleArtist apple = found.get(name.musicbrainzId());
            if (apple == null) {
                continue;
            }
            Artist artist = registered.get(apple.itunesArtistId());
            if (artist == null) {
                candidates.add(candidate(apple.itunesArtistId(), name.name(), ArtistCandidateOrigin.SIMILAR,
                        apple.korean(), name.musicbrainzId()));
            } else if (sameName(artist.getName(), name.name())
                    && fillMusicbrainzId(artist, name.musicbrainzId(), foundAt)) {
                mbidsFilled++;
            }
        }
        if (!candidates.isEmpty()) {
            repository.enrich(candidates);
        }
        List<NewCandidate> overseas = candidates.stream().filter(candidate -> !candidate.domestic()).toList();
        return new SimilarNamesSaved(overseas.isEmpty() ? 0 : repository.insertIfAbsent(overseas, foundAt),
                mbidsFilled);
    }

    // 통과한 후보의 등록과 대표곡 저장을 한 트랜잭션으로. 도중에 실패하면 후보로 남아 다음 실행에서 다시 봄
    @Transactional
    public Accepted accept(DueCandidate candidate, String name, List<Song> tracks, LocalDateTime checkedAt) {
        registrar.registerArtist(candidate.itunesArtistId(), cut(name));
        Artist artist = artistRepository.findByItunesArtistId(candidate.itunesArtistId()).orElseThrow();
        if (candidate.musicbrainzId() != null) {
            fillMusicbrainzId(artist, candidate.musicbrainzId(), checkedAt);
        }
        repository.accept(candidate.id(), checkedAt);
        return new Accepted(artist.getId(), trackWriter.replace(artist.getId(), tracks, checkedAt));
    }

    // 같은 MBID의 아티스트가 이미 있으면 비워 둠. 비슷한 아티스트 연결이 둘 중 어느 쪽인지 흔들리지 않게 함
    private boolean fillMusicbrainzId(Artist artist, String musicbrainzId, LocalDateTime checkedAt) {
        if (artist.getMusicbrainzId() != null || !artistRepository.findByMusicbrainzId(musicbrainzId).isEmpty()) {
            return false;
        }
        artist.recordMusicbrainzId(musicbrainzId, MbidSource.WIKIDATA, checkedAt);
        return true;
    }

    private static boolean sameName(String first, String second) {
        String normalized = ArtistNames.normalize(first);
        return !normalized.isEmpty() && normalized.equals(ArtistNames.normalize(second));
    }

    private static String cut(String name) {
        return name.length() <= NAME_LIMIT ? name : name.substring(0, NAME_LIMIT);
    }

    private int save(List<NewCandidate> candidates, LocalDateTime readAt) {
        if (candidates.isEmpty()) {
            return 0;
        }
        repository.enrich(candidates);
        return repository.insertIfAbsent(candidates, readAt);
    }

    private NewCandidate candidate(long itunesArtistId, String name, ArtistCandidateOrigin origin, boolean domestic,
            String musicbrainzId) {
        return new NewCandidate(itunesArtistId, name, origin, domestic, musicbrainzId,
                screening.rejectsName(itunesArtistId, name));
    }
}
