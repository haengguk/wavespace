package io.github.haengguk.wavespace.repositories;

import java.time.LocalDateTime;

// 한 사용자가 한 곡을 첨부해 쓴 글 수와 가장 최근 글 시각
public record SongMention(Long songId, Long userId, long postCount, LocalDateTime lastPostedAt) {
}
