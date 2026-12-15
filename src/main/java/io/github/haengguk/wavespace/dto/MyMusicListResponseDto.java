package io.github.haengguk.wavespace.dto;

import com.fasterxml.jackson.annotation.JsonProperty;
import io.github.haengguk.wavespace.models.MusicList;

import java.time.LocalDateTime;
import java.util.List;

// "리스트에 담기" 대화상자용. contains는 요청한 곡·앨범이 이미 담겼는지 표시.
// previewImages는 배너가 없는 리스트를 커버로 알아보게 하는 앞 4개 항목의 이미지
public record MyMusicListResponseDto(
        Long id,
        String title,
        String bannerPath,
        boolean ranked,
        @JsonProperty("private")
        boolean isPrivate,
        int itemCount,
        LocalDateTime updatedAt,
        boolean contains,
        List<String> previewImages) {

    public static MyMusicListResponseDto of(MusicList list, boolean contains, List<String> previewImages) {
        return new MyMusicListResponseDto(list.getId(), list.getTitle(), list.getBannerKey(), list.isRanked(),
                list.isPrivate(), list.getItemCount(), list.getUpdatedAt(), contains, previewImages);
    }
}
