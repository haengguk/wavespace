package io.github.haengguk.wavespace.services;

import io.github.haengguk.wavespace.dto.RecommendedSongResponseDto;
import io.github.haengguk.wavespace.models.Song;
import io.github.haengguk.wavespace.repositories.SongMention;

import java.time.LocalDateTime;
import java.util.Comparator;
import java.util.HashMap;
import java.util.HashSet;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Set;

// 커뮤니티에서 요즘 이야기되는 곡 집계. 한 사람이 여러 번 써도 한 명으로 세고, 같은 곡의 다른 판은 하나로 묶음
final class MentionedSongs {

    private static final Comparator<Tally> RANK_ORDER = Comparator
            .comparingInt(Tally::authorCount).reversed()
            .thenComparing(Comparator.comparingLong(Tally::postCount).reversed())
            .thenComparing(Tally::lastPostedAt, Comparator.reverseOrder())
            .thenComparing(Comparator.comparingLong(Tally::representativeId).reversed());

    // 묶음의 대표 판은 글이 가장 많이 달린 판. 곡 상세의 '커뮤니티에서 이 곡 이야기'가 판별로 글을 보여 주기 때문
    private static final Comparator<Edition> REPRESENTATIVE_FIRST = Comparator
            .comparingLong((Edition edition) -> edition.postCount).reversed()
            .thenComparing((Edition edition) -> edition.lastPostedAt, Comparator.reverseOrder())
            .thenComparing(Comparator.comparingLong((Edition edition) -> edition.song.getId()).reversed());

    private MentionedSongs() {
    }

    static List<RecommendedSongResponseDto> rank(List<SongMention> mentions, Map<Long, Song> songs,
            int minAuthors, int size) {
        Map<String, Tally> tallies = new LinkedHashMap<>();
        for (SongMention mention : mentions) {
            Song song = songs.get(mention.songId());
            if (song != null) {
                tallies.computeIfAbsent(SongDuplicates.keyOf(song), key -> new Tally()).add(song, mention);
            }
        }
        return tallies.values().stream()
                .filter(tally -> tally.authorCount() >= minAuthors)
                .sorted(RANK_ORDER)
                .limit(size)
                .map(Tally::toResponse)
                .toList();
    }

    private static final class Tally {
        private final Set<Long> authors = new HashSet<>();
        private final Map<Long, Edition> editions = new HashMap<>();
        private long postCount;
        private LocalDateTime lastPostedAt;

        void add(Song song, SongMention mention) {
            authors.add(mention.userId());
            postCount += mention.postCount();
            lastPostedAt = later(lastPostedAt, mention.lastPostedAt());
            editions.computeIfAbsent(song.getId(), id -> new Edition(song)).add(mention);
        }

        int authorCount() {
            return authors.size();
        }

        long postCount() {
            return postCount;
        }

        LocalDateTime lastPostedAt() {
            return lastPostedAt;
        }

        long representativeId() {
            return representative().getId();
        }

        Song representative() {
            return editions.values().stream().min(REPRESENTATIVE_FIRST).orElseThrow().song;
        }

        RecommendedSongResponseDto toResponse() {
            Song song = representative();
            return new RecommendedSongResponseDto(song.getId(), song.getItunesTrackId(), song.getTitle(),
                    song.getArtist(), song.getImageUrl(), authorCount(), postCount);
        }
    }

    private static final class Edition {
        private final Song song;
        private long postCount;
        private LocalDateTime lastPostedAt;

        Edition(Song song) {
            this.song = song;
        }

        void add(SongMention mention) {
            postCount += mention.postCount();
            lastPostedAt = later(lastPostedAt, mention.lastPostedAt());
        }
    }

    private static LocalDateTime later(LocalDateTime current, LocalDateTime candidate) {
        if (current == null) {
            return candidate;
        }
        return candidate != null && candidate.isAfter(current) ? candidate : current;
    }
}
