package io.github.haengguk.wavespace.dto;

import com.fasterxml.jackson.annotation.JsonProperty;
import io.github.haengguk.wavespace.models.MusicList;
import io.github.haengguk.wavespace.models.User;

import java.time.LocalDateTime;
import java.util.List;

// 목록 카드. previewImages는 앞 10개 항목의 커버(아티스트는 사진)로, 내려간 곡·앨범처럼 이미지가 없는 항목은 뺌.
// description은 탐색 카드의 설명 미리보기용 원문
public record MusicListSummaryResponseDto(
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
        LocalDateTime updatedAt,
        Owner owner,
        List<String> previewImages) {

    public record Owner(Long id, String username, String avatarPath, boolean operator) {

        public static Owner of(User user) {
            return new Owner(user.getId(), user.getDisplayName(), user.getAvatarPath(), user.isOperator());
        }
    }

    public static MusicListSummaryResponseDto of(MusicList list, List<String> previewImages) {
        return new MusicListSummaryResponseDto(list.getId(), list.getTitle(), list.getDescription(), list.getBannerKey(),
                list.isRanked(), list.isPrivate(),
                list.isPinned(), list.getItemCount(),
                list.getLikeCount(), list.getCommentCount(), list.getUpdatedAt(),
                Owner.of(list.getUser()), previewImages);
    }
}
