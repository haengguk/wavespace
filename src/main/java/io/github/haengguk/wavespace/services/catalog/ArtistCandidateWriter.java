package io.github.haengguk.wavespace.services.catalog;

import io.github.haengguk.wavespace.models.AppleSubgenre;
import io.github.haengguk.wavespace.models.ArtistCandidateOrigin;
import io.github.haengguk.wavespace.models.SubgenreOrigin;
import io.github.haengguk.wavespace.repositories.ArtistCandidateRepository;
import io.github.haengguk.wavespace.repositories.ArtistCandidateRepository.NewCandidate;
import io.github.haengguk.wavespace.services.catalog.AppleGenreFeedClient.FeedArtist;
import io.github.haengguk.wavespace.services.catalog.WikidataQueryClient.KoreanArtist;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.LocalDateTime;
import java.util.List;

// 후보 출처 하나의 결과를 짧은 트랜잭션으로 반영. 읽은 시각도 함께 남겨 저장하지 못한 출처는 다시 읽게 함
@Service
public class ArtistCandidateWriter {

    private final ArtistCandidateRepository repository;
    private final CandidateScreening screening;

    public ArtistCandidateWriter(ArtistCandidateRepository repository, CandidateScreening screening) {
        this.repository = repository;
        this.screening = screening;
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
