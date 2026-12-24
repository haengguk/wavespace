package io.github.haengguk.wavespace.services.catalog;

import io.github.haengguk.wavespace.models.PreferredGenre;
import io.github.haengguk.wavespace.models.Song;
import io.github.haengguk.wavespace.repositories.DigPoolRepository;
import io.github.haengguk.wavespace.repositories.SongRepository;
import io.github.haengguk.wavespace.services.SongVersionService;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.LocalDateTime;
import java.util.List;
import java.util.Map;
import java.util.Objects;
import java.util.function.Function;
import java.util.stream.Collectors;

// 외부 호출을 마친 장르 인기곡 결과를 장르마다 짧은 트랜잭션으로 반영. 곡은 없는 것만 넣고 기존 곡은 덮어쓰지 않음
@Service
public class GenreTopTrackWriter {

    private final SongRepository songRepository;
    private final DigPoolRepository poolRepository;
    private final SongVersionService songVersionService;

    public GenreTopTrackWriter(SongRepository songRepository, DigPoolRepository poolRepository,
            SongVersionService songVersionService) {
        this.songRepository = songRepository;
        this.poolRepository = poolRepository;
        this.songVersionService = songVersionService;
    }

    // trackIds 순서가 순위. 담을 곡이 하나도 없으면 기존 목록을 그대로 두고 0. 반환값은 담은 곡 수
    @Transactional
    public int replace(PreferredGenre genre, List<Long> trackIds, List<Song> newSongs, LocalDateTime fetchedAt) {
        poolRepository.insertSongsIfAbsent(newSongs);
        songVersionService.linkSaved(newSongs);
        Map<Long, Song> stored = songRepository.findByItunesTrackIdIn(trackIds).stream()
                .collect(Collectors.toMap(Song::getItunesTrackId, Function.identity()));
        // 권리자 요청으로 내린 곡과 스토어에서 사라진 곡은 후보에 올리지 않음
        List<Long> songIds = trackIds.stream()
                .map(stored::get)
                .filter(Objects::nonNull)
                .filter(Song::isActive)
                .map(Song::getId)
                .toList();
        if (songIds.isEmpty()) {
            return 0;
        }
        poolRepository.replaceGenreTopTracks(genre.name(), songIds, fetchedAt);
        return songIds.size();
    }
}
