package io.github.haengguk.wavespace.dto;

import io.github.haengguk.wavespace.models.User;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;

// 다른 사용자에게 공개해도 되는 값만 담는다.
@Getter
@Setter
@NoArgsConstructor
public class PublicUserResponseDto {
    private Long id;
    private String username;
    private String avatarPath;
    private boolean operator;
    private String bio;
    // 별점만 남긴 평가까지 센 수
    private long reviewCount;
    // 그중 제목이나 본문이 있는 리뷰 수
    private long writtenReviewCount;
    private long postCount;
    private long followerCount;
    private long followingCount;
    private long listenCount;
    private long listenLaterCount;
    private long listCount;
    private boolean followedByMe;

    public static PublicUserResponseDto of(User user, long reviewCount, long writtenReviewCount, long postCount,
            long followerCount, long followingCount, long listenCount, long listenLaterCount,
            long listCount, boolean followedByMe) {
        PublicUserResponseDto dto = new PublicUserResponseDto();
        dto.setId(user.getId());
        dto.setUsername(user.getUsername());
        dto.setAvatarPath(user.getAvatarPath());
        dto.setOperator(user.isOperator());
        dto.setBio(user.getBio() != null ? user.getBio() : "");
        dto.setReviewCount(reviewCount);
        dto.setWrittenReviewCount(writtenReviewCount);
        dto.setPostCount(postCount);
        dto.setFollowerCount(followerCount);
        dto.setFollowingCount(followingCount);
        dto.setListenCount(listenCount);
        dto.setListenLaterCount(listenLaterCount);
        dto.setListCount(listCount);
        dto.setFollowedByMe(followedByMe);
        return dto;
    }
}
