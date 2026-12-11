package io.github.haengguk.wavespace.dto;

import io.github.haengguk.wavespace.models.PreferredGenre;
import io.github.haengguk.wavespace.models.User;
import io.github.haengguk.wavespace.models.UserRole;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;

import java.time.LocalDateTime;
import java.util.Arrays;
import java.util.List;

@Getter
@Setter
@NoArgsConstructor
public class UserResponseDto {
    private Long id;
    private String username;
    private String avatarPath;
    // 본인 설정 화면에만 보이는 로그인 아이디. 소셜 전용 계정은 null
    private String loginId;
    // 다음 사용자 이름 변경 가능 시각. 바꾼 적이 없으면 null
    private LocalDateTime usernameChangeableAt;
    private UserRole role;
    private String bio;
    private boolean onboardingCompleted;
    private String email;
    private boolean emailVerified;
    // 인증을 마칠 때까지 화면이 인증 대기 화면에만 머물러야 하는 계정
    private boolean emailVerificationPending;
    private boolean hasPassword;
    private List<String> linkedProviders;
    private List<String> preferredGenres;
    private long listenCount;
    private long listenLaterCount;
    private long listCount;

    public static UserResponseDto from(User user, long listenCount, long listenLaterCount, long listCount,
            List<String> linkedProviders, boolean emailVerificationPending) {
        UserResponseDto dto = new UserResponseDto();
        dto.setId(user.getId());
        dto.setUsername(user.getUsername());
        dto.setAvatarPath(user.getAvatarPath());
        dto.setLoginId(user.getLoginId());
        dto.setUsernameChangeableAt(user.usernameChangeableAt());
        dto.setRole(user.getRole());
        dto.setBio(user.getBio() != null ? user.getBio() : "");
        dto.setOnboardingCompleted(user.isOnboardingCompleted());
        dto.setEmail(user.getEmail());
        dto.setEmailVerified(user.isEmailVerified());
        dto.setEmailVerificationPending(emailVerificationPending);
        dto.setHasPassword(user.hasPassword());
        dto.setLinkedProviders(linkedProviders);
        dto.setListenCount(listenCount);
        dto.setListenLaterCount(listenLaterCount);
        dto.setListCount(listCount);
        // 선택지 순서로 정렬해 응답을 안정적으로 유지
        dto.setPreferredGenres(Arrays.stream(PreferredGenre.values())
                .filter(user.getPreferredGenres()::contains)
                .map(Enum::name)
                .toList());
        return dto;
    }
}
