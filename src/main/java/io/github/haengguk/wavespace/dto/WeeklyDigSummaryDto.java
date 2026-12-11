package io.github.haengguk.wavespace.dto;

import io.github.haengguk.wavespace.models.Song;
import io.github.haengguk.wavespace.models.WeeklyDigStatus;

import java.time.LocalDate;
import java.util.List;

// 홈 머리용 요약. DB만 읽어 remaining과 songs에 미리듣기 여부는 반영하지 않음. NONE이면 나머지 필드는 null.
// songs는 커버로 보여 줄 최대 3곡. READY면 다음에 들을 순서, DONE이면 담거나 평가한 곡 먼저
public record WeeklyDigSummaryDto(
        WeeklyDigStatus status,
        LocalDate weekStart,
        Integer total,
        Integer remaining,
        Integer saved,
        Integer rated,
        List<SummarySong> songs) {

    public record SummarySong(Long itunesTrackId, String title, String artist, String imageUrl) {

        public static SummarySong from(Song song) {
            return new SummarySong(song.getItunesTrackId(), song.getTitle(), song.getArtist(), song.visibleImageUrl());
        }
    }

    public static WeeklyDigSummaryDto none() {
        return new WeeklyDigSummaryDto(WeeklyDigStatus.NONE, null, null, null, null, null, null);
    }
}
