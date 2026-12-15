package io.github.haengguk.wavespace.dto;

import java.time.LocalDateTime;

// 디깅에서 담은 곡. inListenLater는 같은 곡을 나중에 듣기에도 담았는지, savedAt은 마지막으로 담기를 고른 시각
public record DigSavedSongDto(DigSongDto song, boolean inListenLater, LocalDateTime savedAt) {
}
