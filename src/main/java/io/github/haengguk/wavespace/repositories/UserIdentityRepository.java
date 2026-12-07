package io.github.haengguk.wavespace.repositories;

import io.github.haengguk.wavespace.models.SocialProvider;
import io.github.haengguk.wavespace.models.UserIdentity;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.util.List;
import java.util.Optional;

public interface UserIdentityRepository extends JpaRepository<UserIdentity, Long> {

    Optional<UserIdentity> findByProviderAndProviderUserId(SocialProvider provider, String providerUserId);

    Optional<UserIdentity> findByUserIdAndProvider(Long userId, SocialProvider provider);

    List<UserIdentity> findByUserIdOrderByIdAsc(Long userId);

    long countByUserId(Long userId);

    // 응답에 싣는 연결된 제공자 이름(소문자), 연결한 순서
    default List<String> findLinkedProviderNames(Long userId) {
        return findByUserIdOrderByIdAsc(userId).stream()
                .map(identity -> identity.getProvider().registrationId())
                .toList();
    }

    // 탈퇴 트랜잭션 안에서 호출되므로 영속성 컨텍스트 비우기 금지
    @Modifying(flushAutomatically = true)
    @Query("delete from UserIdentity i where i.userId = :userId")
    int deleteAllByUserId(@Param("userId") Long userId);
}
