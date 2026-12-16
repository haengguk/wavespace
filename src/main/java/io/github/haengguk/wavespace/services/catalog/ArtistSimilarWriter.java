package io.github.haengguk.wavespace.services.catalog;

import io.github.haengguk.wavespace.models.Artist;
import io.github.haengguk.wavespace.models.ArtistSimilar;
import io.github.haengguk.wavespace.models.MbidSource;
import io.github.haengguk.wavespace.repositories.ArtistRepository;
import io.github.haengguk.wavespace.repositories.ArtistSimilarRepository;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.LocalDateTime;
import java.util.List;
import java.util.Map;
import java.util.Objects;
import java.util.function.Function;
import java.util.stream.Collectors;

// 외부 호출을 마친 비슷한 아티스트 결과를 짧은 트랜잭션으로 반영
@Service
public class ArtistSimilarWriter {

    // 점수 순 한 명. 우리 아티스트로 연결되지 않았으면 similarArtistId는 비움
    public record SimilarLookup(String mbid, String name, int score, Long similarArtistId) {
    }

    // MusicBrainz 링크로 새로 알아낸 MBID. 다음 갱신 때 외부 호출 없이 연결하는 데 씀
    public record LearnedMbid(Long artistId, String mbid) {
    }

    private final ArtistRepository artistRepository;
    private final ArtistSimilarRepository similarRepository;

    public ArtistSimilarWriter(ArtistRepository artistRepository, ArtistSimilarRepository similarRepository) {
        this.artistRepository = artistRepository;
        this.similarRepository = similarRepository;
    }

    // MusicBrainz 링크까지 써서 이은 목록
    @Transactional
    public void replace(Long artistId, List<SimilarLookup> similars, List<LearnedMbid> learned,
            LocalDateTime checkedAt) {
        replace(artistId, similars, learned, true, checkedAt);
    }

    // 이미 아는 MBID로만 이은 목록
    @Transactional
    public void replaceKnownLinks(Long artistId, List<SimilarLookup> similars, LocalDateTime checkedAt) {
        replace(artistId, similars, List.of(), false, checkedAt);
    }

    // 받지 못한 아티스트. 기존 목록과 대기 상태는 그대로
    @Transactional
    public void postpone(Long artistId, LocalDateTime failedAt) {
        artistRepository.findById(artistId).ifPresent(artist -> artist.applySimilarFailed(failedAt));
    }

    // 목록은 아티스트 단위로 통째 교체. 빈 목록이면 NONE
    private void replace(Long artistId, List<SimilarLookup> similars, List<LearnedMbid> learned, boolean linkedAll,
            LocalDateTime checkedAt) {
        Artist artist = artistRepository.findById(artistId).orElse(null);
        if (artist == null) {
            return;
        }
        learned.forEach(mbid -> artistRepository.findById(mbid.artistId())
                .filter(target -> target.getMusicbrainzId() == null)
                .ifPresent(target -> target.recordMusicbrainzId(mbid.mbid(), MbidSource.MUSICBRAINZ_URL, checkedAt)));

        similarRepository.deleteByArtistId(artistId);
        List<SimilarLookup> kept = similars.stream().limit(ArtistSimilar.MAX_POSITION).toList();
        Map<Long, Artist> linked = artistRepository.findAllById(kept.stream()
                        .map(SimilarLookup::similarArtistId).filter(Objects::nonNull).distinct().toList())
                .stream().collect(Collectors.toMap(Artist::getId, Function.identity()));
        for (int i = 0; i < kept.size(); i++) {
            SimilarLookup similar = kept.get(i);
            Artist target = similar.similarArtistId() == null ? null : linked.get(similar.similarArtistId());
            similarRepository.save(new ArtistSimilar(artist, (short) (i + 1), similar.mbid(),
                    truncate(similar.name()), similar.score(), target));
        }
        artist.applySimilarChecked(!kept.isEmpty(), linkedAll, checkedAt);
    }

    private static String truncate(String name) {
        return name.length() <= ArtistSimilar.MAX_NAME_LENGTH ? name : name.substring(0, ArtistSimilar.MAX_NAME_LENGTH);
    }
}
