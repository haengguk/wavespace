package io.github.haengguk.wavespace.repositories;

import io.github.haengguk.wavespace.models.PreferredGenre;
import io.github.haengguk.wavespace.models.User;
import jakarta.persistence.LockModeType;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.time.LocalDateTime;
import java.util.Collection;
import java.util.List;
import java.util.Optional;

public interface UserRepository extends JpaRepository<User, Long> {
    Optional<User> findByUsername(String username);

    // 파생 메서드의 IgnoreCase는 upper()로 비교해 lower() 유니크 인덱스를 타지 않으므로 직접 작성
    @Query("select u from User u where lower(u.loginId) = lower(:loginId)")
    Optional<User> findByLoginIdLower(@Param("loginId") String loginId);

    @Query("select count(u) > 0 from User u where lower(u.loginId) = lower(:loginId)")
    boolean existsByLoginIdLower(@Param("loginId") String loginId);

    @Query("select count(u) > 0 from User u where lower(u.username) = lower(:username) and u.id <> :exceptUserId")
    boolean existsByUsernameLower(@Param("username") String username, @Param("exceptUserId") Long exceptUserId);

    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("select u from User u where u.id = :id")
    Optional<User> findByIdForUpdate(@Param("id") Long id);

    long countByAvatarKeyIsNotNull();

    // 고아 정리에서 아직 쓰이는 사진 키만 골라냄. 탈퇴 회원은 키가 비어 있어 걸리지 않음
    @Query("select u.avatarKey from User u where u.avatarKey in :keys")
    List<String> findAvatarKeysIn(@Param("keys") Collection<String> keys);

    // 인증된 이메일만 로그인·계정 찾기에 쓰이며, lower(email)은 인증 이메일 유니크 인덱스와 같은 식
    @Query("""
            select u from User u
            where lower(u.email) = :email and u.emailVerifiedAt is not null and u.deletedAt is null
            """)
    Optional<User> findActiveByVerifiedEmail(@Param("email") String email);

    @Query("""
            select count(u) > 0 from User u
            where lower(u.email) = :email and u.emailVerifiedAt is not null and u.id <> :userId
            """)
    boolean existsVerifiedEmailOfOther(@Param("email") String email, @Param("userId") Long userId);

    // 겹치는 선호 장르 수 → 최근 곡 리뷰 수 → 최신 가입 순. 정렬과 limit을 DB에서 처리해 후보를 전부 읽지 않음. 운영자는 제외
    @Query(value = """
            SELECT u.id FROM users u
            WHERE u.id <> :viewerId AND u.deleted_at IS NULL AND u.role = 'USER'
              AND NOT EXISTS (
                  SELECT 1 FROM follows f WHERE f.follower_id = :viewerId AND f.followee_id = u.id)
            ORDER BY
              (SELECT COUNT(*) FROM user_preferred_genres g
                WHERE g.user_id = u.id AND g.genre IN (:genres)) DESC,
              (SELECT COUNT(*) FROM reviews r
                WHERE r.user_id = u.id AND r.deleted_at IS NULL AND r.song_id IS NOT NULL
                  AND r.created_at >= :since) DESC,
              u.id DESC
            LIMIT :size
            """, nativeQuery = true)
    List<Long> findSuggestedUserIds(@Param("viewerId") Long viewerId, @Param("genres") Collection<String> genres,
            @Param("since") LocalDateTime since, @Param("size") int size);

    @Query("select u.id as userId, g as genre from User u join u.preferredGenres g where u.id in :userIds")
    List<UserGenre> findPreferredGenresByUserIds(@Param("userIds") Collection<Long> userIds);

    interface UserGenre {
        Long getUserId();

        PreferredGenre getGenre();
    }
}
