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
import io.github.haengguk.wavespace.repositories.ArtistRepository;
import io.github.haengguk.wavespace.services.catalog.AppleGenreFeedClient.FeedArtist;
import io.github.haengguk.wavespace.services.catalog.WikidataQueryClient.KoreanArtist;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.LocalDateTime;
import java.util.List;

// 후보 출처 하나의 결과와 통과한 후보의 등록을 짧은 트랜잭션으로 반영.
// 출처를 읽은 시각도 함께 남겨 저장하지 못한 출처는 다시 읽게 함
@Service
public class ArtistCandidateWriter {

    // artists.name 길이
    private static final int NAME_LIMIT = 255;

    public record Accepted(Long artistId, int tracks) {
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

    // 통과한 후보의 등록과 대표곡 저장을 한 트랜잭션으로. 도중에 실패하면 후보로 남아 다음 실행에서 다시 봄
    @Transactional
    public Accepted accept(DueCandidate candidate, String name, List<Song> tracks, LocalDateTime checkedAt) {
        registrar.registerArtist(candidate.itunesArtistId(), cut(name));
        Artist artist = artistRepository.findByItunesArtistId(candidate.itunesArtistId()).orElseThrow();
        // 같은 MBID의 아티스트가 이미 있으면 비워 둠. 비슷한 아티스트 연결이 둘 중 어느 쪽인지 흔들리지 않게 함
        String mbid = candidate.musicbrainzId();
        if (mbid != null && artist.getMusicbrainzId() == null
                && artistRepository.findByMusicbrainzId(mbid).isEmpty()) {
            artist.recordMusicbrainzId(mbid, MbidSource.WIKIDATA, checkedAt);
        }
        repository.accept(candidate.id(), checkedAt);
        return new Accepted(artist.getId(), trackWriter.replace(artist.getId(), tracks, checkedAt));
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
