package io.github.haengguk.wavespace.services.catalog;

import io.github.haengguk.wavespace.models.CatalogStatus;
import io.github.haengguk.wavespace.models.ChartEntry;
import io.github.haengguk.wavespace.models.ChartType;
import io.github.haengguk.wavespace.models.Song;
import io.github.haengguk.wavespace.models.Texts;
import io.github.haengguk.wavespace.repositories.ChartEntryRepository;
import io.github.haengguk.wavespace.repositories.SongRepository;
import io.github.haengguk.wavespace.services.SongVersionService;
import io.github.haengguk.wavespace.services.catalog.AppleChartClient.ChartFeedEntry;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.LocalDateTime;
import java.util.ArrayList;
import java.util.HashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.function.Function;
import java.util.stream.Collectors;

// 외부 호출이 모두 끝난 뒤 차트와 곡을 짧은 트랜잭션 하나로 반영한다. 중간에 실패하면 기존 차트가 그대로 남는다.
@Service
public class CatalogChartWriter {

    private final SongRepository songRepository;
    private final ChartEntryRepository chartEntryRepository;
    private final SongVersionService songVersionService;

    public CatalogChartWriter(SongRepository songRepository, ChartEntryRepository chartEntryRepository,
            SongVersionService songVersionService) {
        this.songRepository = songRepository;
        this.chartEntryRepository = chartEntryRepository;
        this.songVersionService = songVersionService;
    }

    // rankedTrackIds의 순서가 순위다. 반환값은 반영한 차트 항목 수이며, 0이면 기존 차트를 바꾸지 않았다.
    @Transactional
    public int replaceSongChart(String country, LocalDateTime fetchedAt, List<Long> rankedTrackIds,
            List<Song> lookedUpSongs) {
        insertMissingSongs(lookedUpSongs);
        Map<Long, Song> songsByTrackId = songRepository.findByItunesTrackIdIn(rankedTrackIds).stream()
                .collect(Collectors.toMap(Song::getItunesTrackId, Function.identity()));

        List<ChartEntry> entries = new ArrayList<>();
        for (int index = 0; index < rankedTrackIds.size(); index++) {
            Song song = songsByTrackId.get(rankedTrackIds.get(index));
            // 권리자 요청으로 내린 곡과 스토어에서 사라진 곡은 차트에 올리지 않는다.
            if (song == null || song.getCatalogStatus() != CatalogStatus.ACTIVE) {
                continue;
            }
            ChartEntry entry = newEntry(country, ChartType.SONGS, index + 1, fetchedAt);
            entry.setSong(song);
            entries.add(entry);
        }
        return replace(country, ChartType.SONGS, entries);
    }

    @Transactional
    public int replaceAlbumChart(String country, LocalDateTime fetchedAt, List<ChartFeedEntry> feedEntries) {
        List<ChartEntry> entries = new ArrayList<>();
        Set<Long> seen = new HashSet<>();
        for (ChartFeedEntry feedEntry : feedEntries) {
            if (!seen.add(feedEntry.id())) {
                continue;
            }
            ChartEntry entry = newEntry(country, ChartType.ALBUMS, seen.size(), fetchedAt);
            entry.setItunesCollectionId(feedEntry.id());
            entry.setTitle(Texts.limit(feedEntry.name(), Texts.TEXT_LENGTH));
            entry.setArtistName(Texts.limit(feedEntry.artistName(), Texts.TEXT_LENGTH));
            entry.setImageUrl(Texts.fitUrl(feedEntry.artworkUrl(), Texts.TEXT_LENGTH));
            entry.setStoreUrl(Texts.fitUrl(feedEntry.url(), Texts.URL_LENGTH));
            entries.add(entry);
        }
        return replace(country, ChartType.ALBUMS, entries);
    }

    // 사용자가 그 사이 먼저 만든 곡은 건드리지 않고 없는 곡만 넣는다.
    private void insertMissingSongs(List<Song> lookedUpSongs) {
        if (lookedUpSongs.isEmpty()) {
            return;
        }
        List<Long> ids = lookedUpSongs.stream().map(Song::getItunesTrackId).toList();
        Set<Long> existing = songRepository.findByItunesTrackIdIn(ids).stream()
                .map(Song::getItunesTrackId)
                .collect(Collectors.toSet());
        songVersionService.linkSaved(songRepository.saveAllAndFlush(lookedUpSongs.stream()
                .filter(song -> !existing.contains(song.getItunesTrackId()))
                .toList()));
    }

    private int replace(String country, ChartType type, List<ChartEntry> entries) {
        // 변환 결과가 비면 차트를 비우지 않고 기존 값을 유지한다.
        if (entries.isEmpty()) {
            return 0;
        }
        chartEntryRepository.deleteByCountryAndChartType(country, type);
        chartEntryRepository.saveAll(entries);
        return entries.size();
    }

    private ChartEntry newEntry(String country, ChartType type, int rank, LocalDateTime fetchedAt) {
        ChartEntry entry = new ChartEntry();
        entry.setCountry(country);
        entry.setChartType(type);
        entry.setRank(rank);
        entry.setFetchedAt(fetchedAt);
        return entry;
    }
}
