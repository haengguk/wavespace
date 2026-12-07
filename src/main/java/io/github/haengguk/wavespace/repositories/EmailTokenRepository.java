package io.github.haengguk.wavespace.repositories;

import io.github.haengguk.wavespace.models.EmailToken;
import io.github.haengguk.wavespace.models.EmailTokenPurpose;
import jakarta.persistence.LockModeType;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.time.LocalDateTime;
import java.util.Optional;

public interface EmailTokenRepository extends JpaRepository<EmailToken, Long> {

    // 같은 토큰으로 동시에 들어온 요청을 직렬화해 한 번만 쓰이게 함
    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("select t from EmailToken t where t.tokenHash = :tokenHash")
    Optional<EmailToken> findByTokenHashForUpdate(@Param("tokenHash") String tokenHash);

    // 인증 재발송 대상(변경 대기 중인 주소) 확인용. 만료 여부는 보지 않음
    Optional<EmailToken> findFirstByUserIdAndPurposeAndUsedAtIsNullOrderByIdDesc(
            Long userId, EmailTokenPurpose purpose);

    // 사용자 엔티티를 같은 트랜잭션에서 계속 쓰므로 영속성 컨텍스트 비우기 금지
    @Modifying(flushAutomatically = true)
    @Query("update EmailToken t set t.usedAt = :now where t.userId = :userId and t.purpose = :purpose and t.usedAt is null")
    int invalidateUnused(@Param("userId") Long userId, @Param("purpose") EmailTokenPurpose purpose,
            @Param("now") LocalDateTime now);

    @Modifying(flushAutomatically = true)
    @Query("delete from EmailToken t where t.userId = :userId")
    int deleteAllByUserId(@Param("userId") Long userId);

    @Modifying(clearAutomatically = true, flushAutomatically = true)
    @Query("delete from EmailToken t where t.expiresAt < :expiredBefore")
    int deleteExpiredBefore(@Param("expiredBefore") LocalDateTime expiredBefore);
}
