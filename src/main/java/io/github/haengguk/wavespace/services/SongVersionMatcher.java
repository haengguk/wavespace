package io.github.haengguk.wavespace.services;

import io.github.haengguk.wavespace.models.Song;
import io.github.haengguk.wavespace.repositories.SongVersionRepository.SongVersion;

import java.util.ArrayList;
import java.util.Collection;
import java.util.Comparator;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Optional;

// 같은 곡의 다른 판 찾기. 아티스트 번호와 괄호까지 포함한 제목이 같고, 길이 차이가 3초, 발매 연도 차이가 10년 이내면 같은 곡.
// 잘못 묶으면 다른 곡의 점수가 섞이므로, 괄호를 무시하는 SongDuplicates보다 좁은 기준
final class SongVersionMatcher {

    static final int MAX_DURATION_GAP_MS = 3_000;
    // 같은 연주자가 오래 뒤 다시 녹음한 곡은 제목이 같고 길이도 3초 안에 들 수 있어 발매 연도로 구분
    static final int MAX_RELEASE_YEAR_GAP = 10;
    private static final int UNKNOWN_YEAR = 0;
    // 저장 전 곡의 자리. 저장하면 가장 큰 번호를 받으므로 맨 뒤에서 비교
    private static final long UNSAVED_ID = Long.MAX_VALUE;

    // baseId는 묶음의 기준 곡, songId는 새로 들어갈 곡
    record Link(long baseId, long songId) {
    }

    private record Key(long itunesArtistId, String title) {
    }

    private SongVersionMatcher() {
    }

    // songs는 기준 곡과 혼자인 곡. 판끼리 비교하면 3초, 6초, 9초로 줄줄이 이어지므로 기준 곡하고만 비교.
    // 먼저 저장된 곡이 기준 곡이 되도록 번호 순으로 처리
    static List<Link> findLinks(Collection<SongVersion> songs) {
        Map<Key, List<SongVersion>> byTitle = new LinkedHashMap<>();
        for (SongVersion song : songs) {
            String title = SearchResultDuplicates.titleKey(song.title());
            if (!title.isEmpty()) {
                byTitle.computeIfAbsent(new Key(song.itunesArtistId(), title), key -> new ArrayList<>()).add(song);
            }
        }
        List<Link> links = new ArrayList<>();
        byTitle.values().stream()
                .filter(sameTitle -> sameTitle.size() > 1)
                .forEach(sameTitle -> addLinks(sameTitle, links));
        return links;
    }

    // 아직 저장하지 않은 곡이 저장되면 묶일 기준 곡의 번호. songs는 같은 아티스트의 기준 곡과 혼자인 곡
    static Optional<Long> findBase(Song unsaved, Collection<SongVersion> songs) {
        List<SongVersion> withUnsaved = new ArrayList<>(songs);
        withUnsaved.add(new SongVersion(UNSAVED_ID, unsaved.getItunesTrackId(), unsaved.getItunesArtistId(),
                unsaved.getTitle(), unsaved.getDurationMs(), unsaved.getReleaseYear(), null));
        return findLinks(withUnsaved).stream()
                .filter(link -> link.songId() == UNSAVED_ID)
                .map(Link::baseId)
                .findFirst();
    }

    private static void addLinks(List<SongVersion> sameTitle, List<Link> links) {
        List<SongVersion> bases = new ArrayList<>(sameTitle.stream().filter(song -> song.groupId() != null).toList());
        List<SongVersion> alone = sameTitle.stream()
                .filter(song -> song.groupId() == null)
                .sorted(Comparator.comparingLong(SongVersion::id))
                .toList();
        for (SongVersion song : alone) {
            nearest(song, bases).ifPresentOrElse(
                    base -> links.add(new Link(base.id(), song.id())),
                    () -> bases.add(song));
        }
    }

    private static Optional<SongVersion> nearest(SongVersion song, List<SongVersion> bases) {
        return bases.stream()
                .filter(base -> gap(base, song) <= MAX_DURATION_GAP_MS && isReleasedNearby(base, song))
                .min(Comparator.comparingInt((SongVersion base) -> gap(base, song))
                        .thenComparingLong(SongVersion::id));
    }

    private static int gap(SongVersion first, SongVersion second) {
        return Math.abs(first.durationMs() - second.durationMs());
    }

    // 어느 한쪽이라도 발매 연도를 모르면 길이까지만 비교
    private static boolean isReleasedNearby(SongVersion first, SongVersion second) {
        return first.releaseYear() == UNKNOWN_YEAR || second.releaseYear() == UNKNOWN_YEAR
                || Math.abs(first.releaseYear() - second.releaseYear()) <= MAX_RELEASE_YEAR_GAP;
    }
}
