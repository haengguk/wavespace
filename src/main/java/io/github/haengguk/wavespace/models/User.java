package io.github.haengguk.wavespace.models;

import jakarta.persistence.*;
import lombok.AccessLevel;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;

import java.time.Duration;
import java.time.LocalDateTime;
import java.util.EnumSet;
import java.util.Set;

@Entity
@Getter
@Setter
@NoArgsConstructor
@Table(name = "users")
public class User {

    public static final String WITHDRAWN_DISPLAY_NAME = "탈퇴한 사용자";
    private static final String WITHDRAWN_USERNAME_PREFIX = "deleted-";
    public static final int MAX_EMAIL_LENGTH = 254;
    public static final int MAX_SUSPENSION_REASON_LENGTH = 500;
    public static final int MAX_AVATAR_KEY_LENGTH = 100;
    // 무기한 정지 표현. 날짜 비교만으로 정지 여부를 판단하기 위한 먼 미래 값
    public static final LocalDateTime INDEFINITE_SUSPENSION = LocalDateTime.of(9999, 12, 31, 0, 0);
    public static final Duration USERNAME_CHANGE_INTERVAL = Duration.ofDays(14);

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(nullable = false, unique = true)
    private String username;

    // 비밀번호 로그인 전용이라 공개 화면에 쓰지 않음. 소셜 전용·탈퇴 계정은 null
    @Column(name = "login_id")
    @Setter(AccessLevel.NONE)
    private String loginId;

    // 가입 때 정한 이름은 변경으로 치지 않아 첫 변경은 바로 가능
    @Setter(AccessLevel.NONE)
    private LocalDateTime usernameChangedAt;

    // 소셜 가입 계정은 비밀번호가 없음
    @Column
    private String password;

    @Column
    private String bio;

    // 프로필 사진의 R2 객체 키. 사진이 없으면 null
    @Column(name = "avatar_key", length = MAX_AVATAR_KEY_LENGTH)
    @Setter(AccessLevel.NONE)
    private String avatarKey;

    private LocalDateTime deletedAt;

    private LocalDateTime onboardedAt;

    @Column(length = MAX_EMAIL_LENGTH)
    private String email;

    private LocalDateTime emailVerifiedAt;

    private LocalDateTime termsAgreedAt;

    // 관리자 지정은 운영 DB에서 SQL로만 하므로 변경 메서드 없음
    @Enumerated(EnumType.STRING)
    @Column(nullable = false, length = 16)
    @Setter(AccessLevel.NONE)
    private UserRole role = UserRole.USER;

    @Setter(AccessLevel.NONE)
    private LocalDateTime suspendedUntil;

    @Column(length = MAX_SUSPENSION_REASON_LENGTH)
    @Setter(AccessLevel.NONE)
    private String suspensionReason;

    @ElementCollection
    @Enumerated(EnumType.STRING)
    @CollectionTable(name = "user_preferred_genres", joinColumns = @JoinColumn(name = "user_id"))
    @Column(name = "genre", nullable = false, length = 30)
    @Setter(AccessLevel.NONE)
    private Set<PreferredGenre> preferredGenres = EnumSet.noneOf(PreferredGenre.class);

    @Column(name = "created_at", nullable = false, updatable = false)
    @Setter(AccessLevel.NONE)
    private LocalDateTime createdAt = LocalDateTime.now();

    @Enumerated(EnumType.STRING)
    @Column(name = "signup_method", nullable = false, updatable = false, length = 16)
    @Setter(AccessLevel.NONE)
    private SignupMethod signupMethod = SignupMethod.PASSWORD;

    public User(String loginId, String username, String password) {
        this.loginId = loginId;
        this.username = username;
        this.password = password;
    }

    // 로그인 아이디와 사용자 이름이 같은 회원. 분리 전 가입한 회원과 같은 상태
    public User(String username, String password) {
        this(username, username, password);
    }

    public static User socialSignup(String username, SocialProvider provider) {
        User user = new User(null, username, null);
        user.signupMethod = SignupMethod.of(provider);
        return user;
    }

    public boolean hasPassword() {
        return password != null;
    }

    // 바꾼 적이 없으면 null(언제든 변경 가능)
    public LocalDateTime usernameChangeableAt() {
        return usernameChangedAt == null ? null : usernameChangedAt.plus(USERNAME_CHANGE_INTERVAL);
    }

    public boolean canChangeUsernameAt(LocalDateTime now) {
        LocalDateTime changeableAt = usernameChangeableAt();
        return changeableAt == null || !now.isBefore(changeableAt);
    }

    public void changeUsername(String username, LocalDateTime now) {
        this.username = username;
        this.usernameChangedAt = now;
    }

    // 이미 정한 로그인 아이디는 바꾸지 않음
    public void assignLoginId(String loginId) {
        if (this.loginId == null) {
            this.loginId = loginId;
        }
    }

    public boolean isOnboardingCompleted() {
        return onboardedAt != null;
    }

    // 이미 완료한 사용자는 완료 시각을 유지한다.
    public void completeOnboarding() {
        if (onboardedAt == null) {
            onboardedAt = LocalDateTime.now();
        }
    }

    public boolean isEmailVerified() {
        return emailVerifiedAt != null;
    }

    // 비밀번호 가입 계정은 이메일이 유일한 복구 수단이라 인증 전 이용 제한 대상. 소셜 가입은 제공자가 본인 확인을 대신함.
    // 관리자는 서버에서 직접 만들고 복구하므로 이메일 없이 이용
    public boolean isEmailVerificationPending() {
        return signupMethod == SignupMethod.PASSWORD && !isEmailVerified() && !isWithdrawn() && !isAdmin();
    }

    // 미인증 주소는 언제든 바꿀 수 있고, 인증 상태는 새 주소에서 다시 시작
    public void changeUnverifiedEmail(String normalizedEmail) {
        this.email = normalizedEmail;
        this.emailVerifiedAt = null;
    }

    public void verifyEmail(String normalizedEmail, LocalDateTime now) {
        this.email = normalizedEmail;
        this.emailVerifiedAt = now;
    }

    public void replacePreferredGenres(Set<PreferredGenre> genres) {
        preferredGenres.clear();
        preferredGenres.addAll(genres);
    }

    public boolean isAdmin() {
        return role == UserRole.ADMIN;
    }

    // 이름 옆에 '운영자'로 알리고 추천·취향 일치·팔로우에서 빼는 계정
    public boolean isOperator() {
        return isAdmin() && !isWithdrawn();
    }

    public boolean isSuspendedAt(LocalDateTime now) {
        return suspendedUntil != null && suspendedUntil.isAfter(now);
    }

    // 다시 정지하면 기한과 사유를 새 값으로 덮어쓰기
    public void suspend(LocalDateTime until, String reason) {
        this.suspendedUntil = until;
        this.suspensionReason = reason;
    }

    public void liftSuspension() {
        this.suspendedUntil = null;
        this.suspensionReason = null;
    }

    public boolean isWithdrawn() {
        return deletedAt != null;
    }

    // 작성한 글에 아이디 대신 표시되는 이름
    public String getDisplayName() {
        return isWithdrawn() ? WITHDRAWN_DISPLAY_NAME : username;
    }

    // API에 내보내는 사진 경로. 탈퇴 회원은 이니셜 자리로 돌아가도록 null
    public String getAvatarPath() {
        return isWithdrawn() ? null : avatarKey;
    }

    // 바꾸기 전 키를 돌려줘 호출한 쪽이 커밋 뒤 이전 객체를 지우게 함
    public String replaceAvatarKey(String avatarKey) {
        String previous = this.avatarKey;
        this.avatarKey = avatarKey;
        return previous;
    }

    // 같은 아이디 재가입을 위한 아이디 변경과 로그인 불가 비밀번호로 교체
    public void withdraw(String unusableEncodedPassword) {
        this.deletedAt = LocalDateTime.now();
        this.username = WITHDRAWN_USERNAME_PREFIX + id;
        // 같은 로그인 아이디로 다시 가입 가능
        this.loginId = null;
        this.password = unusableEncodedPassword;
        this.bio = null;
        this.avatarKey = null;
        // 인증 주소 유니크 인덱스에서 빠져 같은 주소로 다시 가입·인증 가능
        this.email = null;
        this.emailVerifiedAt = null;
        this.preferredGenres.clear();
    }
}
