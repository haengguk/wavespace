package io.github.haengguk.wavespace.services.catalog;

import io.github.haengguk.wavespace.models.AppleSubgenre;
import io.github.haengguk.wavespace.models.Artist;
import io.github.haengguk.wavespace.models.ArtistDigTrack;
import io.github.haengguk.wavespace.models.Song;
import io.github.haengguk.wavespace.models.SubgenreOrigin;
import io.github.haengguk.wavespace.repositories.ArtistCandidateRepository;
import io.github.haengguk.wavespace.repositories.ArtistDigTrackRepository;
import io.github.haengguk.wavespace.repositories.ArtistRepository;
import io.github.haengguk.wavespace.repositories.DigPoolRepository;
import io.github.haengguk.wavespace.repositories.DigPoolRepository.SongGenre;
import io.github.haengguk.wavespace.repositories.SongRepository;
import io.github.haengguk.wavespace.services.SongVersionService;
import io.github.haengguk.wavespace.services.catalog.ArtistLabelParser.ParsedLabel;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.LocalDateTime;
import java.util.HashMap;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.function.Function;
import java.util.stream.Collectors;

// 외부 호출을 마친 대표곡 결과를 아티스트마다 짧은 트랜잭션으로 반영.
// 곡은 없는 것만 넣고, 재검증 전용 CatalogSongWriter는 쓰지 않음
@Service
public class ArtistDigTrackWriter {

    private final ArtistRepository artistRepository;
    private final ArtistDigTrackRepository digTrackRepository;
    private final SongRepository songRepository;
    private final DigPoolRepository poolRepository;
    private final ArtistCandidateRepository candidateRepository;
    private final SongVersionService songVersionService;

    public ArtistDigTrackWriter(ArtistRepository artistRepository, ArtistDigTrackRepository digTrackRepository,
            SongRepository songRepository, DigPoolRepository poolRepository,
            ArtistCandidateRepository candidateRepository, SongVersionService songVersionService) {
        this.artistRepository = artistRepository;
        this.digTrackRepository = digTrackRepository;
        this.songRepository = songRepository;
        this.poolRepository = poolRepository;
        this.candidateRepository = candidateRepository;
        this.songVersionService = songVersionService;
    }

    // tracks 순서가 대표곡 순위. 목록은 아티스트 단위로 통째 교체하고, 담긴 곡이 없으면 NONE.
    // 곡의 장르 이름이 하위 장르 하나로 정해지면 아티스트의 하위 장르로도 남김. 반환값은 담은 곡 수
    @Transactional
    public int replace(Long artistId, List<Song> tracks, LocalDateTime checkedAt) {
        Artist artist = artistRepository.findById(artistId).orElse(null);
        if (artist == null) {
            return 0;
        }
        List<Song> limited = tracks.stream().limit(ArtistDigTrack.MAX_POSITION).toList();
        poolRepository.insertSongsIfAbsent(limited);
        songVersionService.linkSaved(limited);
        Map<Long, Song> stored = songRepository.findByItunesTrackIdIn(
                        limited.stream().map(Song::getItunesTrackId).toList())
                .stream().collect(Collectors.toMap(Song::getItunesTrackId, Function.identity()));

        digTrackRepository.deleteByArtistId(artistId);
        Set<Integer> subgenreIds = new LinkedHashSet<>();
        short position = 0;
        for (Song track : limited) {
            Song song = stored.get(track.getItunesTrackId());
            // 권리자 요청으로 내린 곡과 스토어에서 사라진 곡은 후보에 올리지 않음
            if (song == null || !song.isActive()) {
                continue;
            }
            digTrackRepository.save(new ArtistDigTrack(artist, song, ++position));
            AppleSubgenre.findByItunesName(song.getGenre()).map(AppleSubgenre::getId).ifPresent(subgenreIds::add);
        }
        candidateRepository.addSubgenres(List.of(artist.getItunesArtistId()), subgenreIds, SubgenreOrigin.SONG);
        artist.applyDigChecked(position > 0, checkedAt);
        return position;
    }

    // 조회 응답에서 통째로 빠진 아티스트. 기존 대표곡은 그대로
    @Transactional
    public void postpone(Long artistId, LocalDateTime checkedAt) {
        artistRepository.findById(artistId).ifPresent(artist -> artist.applyDigMissing(checkedAt));
    }

    // 조회 자체가 실패한 아티스트. 있는지 없는지 모르므로 상태는 그대로
    @Transactional
    public void postponeFailed(Long artistId, LocalDateTime failedAt) {
        artistRepository.findById(artistId).ifPresent(artist -> artist.applyDigFailed(failedAt));
    }

    // 하위 장르를 남기기 전에 모은 대표곡의 장르 이름에서 빠진 하위 장르 보충. 외부 호출 없음
    @Transactional
    public void fillSongSubgenres() {
        Map<Integer, Set<Long>> artistsBySubgenre = new HashMap<>();
        for (SongGenre song : poolRepository.findSongGenresWithoutSubgenre()) {
            AppleSubgenre.findByItunesName(song.genre()).ifPresent(subgenre -> artistsBySubgenre
                    .computeIfAbsent(subgenre.getId(), id -> new LinkedHashSet<>())
                    .add(song.itunesArtistId()));
        }
        artistsBySubgenre.forEach((subgenreId, itunesArtistIds) ->
                candidateRepository.addSubgenres(itunesArtistIds, List.of(subgenreId), SubgenreOrigin.SONG));
    }

    // 레이블·유통사 목록을 아티스트 단위로 통째 교체
    @Transactional
    public void replaceLabels(Long artistId, List<ParsedLabel> labels, LocalDateTime checkedAt) {
        poolRepository.replaceLabels(artistId, labels, checkedAt);
    }
}
