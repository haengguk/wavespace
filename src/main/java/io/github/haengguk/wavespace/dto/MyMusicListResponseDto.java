package io.github.haengguk.wavespace.dto;

import com.fasterxml.jackson.annotation.JsonProperty;
import io.github.haengguk.wavespace.models.MusicList;

import java.time.LocalDateTime;

// "리스트에 추가" 대화상자용. contains는 요청한 곡·앨범이 이미 담겼는지 표시
public record MyMusicListResponseDto(
        Long id,
        String title,
        boolean ranked,
        @JsonProperty("private")
        boolean isPrivate,
        int itemCount,
        LocalDateTime updatedAt,
        boolean contains) {

    public static MyMusicListResponseDto of(MusicList list, boolean contains) {
        return new MyMusicListResponseDto(list.getId(), list.getTitle(), list.isRanked(), list.isPrivate(), list.getItemCount(),
                list.getUpdatedAt(), contains);
    }
}
