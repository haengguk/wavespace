package io.github.haengguk.wavespace.services;

import io.github.haengguk.wavespace.exceptions.BusinessException;
import io.github.haengguk.wavespace.exceptions.ErrorCode;
import io.github.haengguk.wavespace.exceptions.GlobalExceptionHandler;
import io.github.haengguk.wavespace.media.MediaDeleteRequested;
import io.github.haengguk.wavespace.media.MediaProperties;
import io.github.haengguk.wavespace.media.MediaStorage;
import io.github.haengguk.wavespace.models.User;
import io.github.haengguk.wavespace.repositories.UserRepository;
import io.github.haengguk.wavespace.security.OpaqueTokens;
import io.github.haengguk.wavespace.security.RateLimitRule;
import io.github.haengguk.wavespace.security.RateLimiter;
import org.springframework.context.ApplicationEventPublisher;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.transaction.support.TransactionTemplate;

@Service
public class AvatarService {

    // 키가 업로드마다 새로워 캐시를 비울 일이 없으므로 1년 불변
    static final String CACHE_CONTROL = "public, max-age=31536000, immutable";
    private static final String KEY_PREFIX = "avatars/";

    private final UserRepository userRepository;
    private final MediaStorage mediaStorage;
    private final AvatarImageProcessor imageProcessor;
    private final RateLimiter rateLimiter;
    private final TransactionTemplate transactionTemplate;
    private final ApplicationEventPublisher eventPublisher;
    private final long maxUploadBytes;

    public AvatarService(UserRepository userRepository, MediaStorage mediaStorage,
            AvatarImageProcessor imageProcessor, RateLimiter rateLimiter, TransactionTemplate transactionTemplate,
            ApplicationEventPublisher eventPublisher, MediaProperties mediaProperties) {
        this.userRepository = userRepository;
        this.mediaStorage = mediaStorage;
        this.imageProcessor = imageProcessor;
        this.rateLimiter = rateLimiter;
        this.transactionTemplate = transactionTemplate;
        this.eventPublisher = eventPublisher;
        this.maxUploadBytes = mediaProperties.maxUploadSize().toBytes();
    }

    // R2 업로드는 트랜잭션 밖에서 해 네트워크 대기 동안 DB 연결을 잡지 않음
    public String upload(Long userId, byte[] bytes) {
        rateLimiter.consume(RateLimitRule.AVATAR_UPLOAD_USER, String.valueOf(userId));
        if (bytes == null || bytes.length == 0) {
            throw new BusinessException(ErrorCode.BAD_REQUEST, "올릴 사진을 선택해 주세요.");
        }
        if (bytes.length > maxUploadBytes) {
            throw new BusinessException(ErrorCode.PAYLOAD_TOO_LARGE, GlobalExceptionHandler.AVATAR_TOO_LARGE_MESSAGE);
        }
        byte[] jpeg = imageProcessor.toAvatarJpeg(bytes);
        String key = KEY_PREFIX + userId + "/" + OpaqueTokens.newRawToken() + ".jpg";
        mediaStorage.put(key, jpeg, AvatarImageProcessor.CONTENT_TYPE, CACHE_CONTROL);
        try {
            transactionTemplate.executeWithoutResult(status -> replaceKey(userId, key));
        } catch (RuntimeException e) {
            // DB에 반영되지 않은 새 객체는 바로 회수
            mediaStorage.delete(key);
            throw e;
        }
        return key;
    }

    @Transactional
    public void remove(Long userId) {
        replaceKey(userId, null);
    }

    // 회원 행 잠금으로 같은 회원의 동시 교체에서도 각 요청이 자기가 바꾼 이전 키만 지움
    private void replaceKey(Long userId, String key) {
        User user = userRepository.findByIdForUpdate(userId)
                .filter(found -> !found.isWithdrawn())
                .orElseThrow(() -> new BusinessException(ErrorCode.NOT_FOUND, "사용자를 찾을 수 없습니다."));
        String previous = user.replaceAvatarKey(key);
        if (previous != null) {
            eventPublisher.publishEvent(new MediaDeleteRequested(previous));
        }
    }
}
