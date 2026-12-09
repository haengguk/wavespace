package io.github.haengguk.wavespace.dto;

import com.fasterxml.jackson.annotation.JsonProperty;
import io.github.haengguk.wavespace.models.MusicList;

import java.time.LocalDateTime;
import java.util.List;

public record MusicListDetailResponseDto(
        Long id,
        String title,
        String description,
        String bannerPath,
        boolean ranked,
        @JsonProperty("private")
        boolean isPrivate,
        boolean pinned,
        int itemCount,
        int likeCount,
        int commentCount,
        LocalDateTime createdAt,
        LocalDateTime updatedAt,
        MusicListSummaryResponseDto.Owner owner,
        boolean liked,
        List<MusicListItemResponseDto> items) {

    public static MusicListDetailResponseDto of(MusicList list, List<MusicListItemResponseDto> items, boolean liked) {
        return new MusicListDetailResponseDto(list.getId(), list.getTitle(), list.getDescription(), list.getBannerKey(),
                list.isRanked(), list.isPrivate(), list.isPinned(),
                list.getItemCount(), list.getLikeCount(), list.getCommentCount(), list.getCreatedAt(),
                list.getUpdatedAt(),
                MusicListSummaryResponseDto.Owner.of(list.getUser()),
                liked, items);
    }
}
