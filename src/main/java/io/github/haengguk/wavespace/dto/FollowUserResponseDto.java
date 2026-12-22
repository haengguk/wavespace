package io.github.haengguk.wavespace.dto;

import io.github.haengguk.wavespace.models.User;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;

// 팔로워·팔로잉 목록의 한 사람. 공개해도 되는 값만 담음
@Getter
@Setter
@NoArgsConstructor
public class FollowUserResponseDto {
    private Long id;
    private String username;
    private String avatarPath;
    private boolean operator;
    private String bio;
    private boolean followedByMe;

    public static FollowUserResponseDto of(User user, boolean followedByMe) {
        FollowUserResponseDto dto = new FollowUserResponseDto();
        dto.setId(user.getId());
        dto.setUsername(user.getUsername());
        dto.setAvatarPath(user.getAvatarPath());
        dto.setOperator(user.isOperator());
        dto.setBio(user.getBio() != null ? user.getBio() : "");
        dto.setFollowedByMe(followedByMe);
        return dto;
    }
}
