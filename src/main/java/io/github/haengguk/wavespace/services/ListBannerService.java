package io.github.haengguk.wavespace.services;

import io.github.haengguk.wavespace.exceptions.BusinessException;
import io.github.haengguk.wavespace.exceptions.ErrorCode;
import io.github.haengguk.wavespace.exceptions.GlobalExceptionHandler;
import io.github.haengguk.wavespace.media.MediaDeleteRequested;
import io.github.haengguk.wavespace.media.MediaProperties;
import io.github.haengguk.wavespace.media.MediaStorage;
import io.github.haengguk.wavespace.models.MusicList;
import io.github.haengguk.wavespace.repositories.MusicListRepository;
import io.github.haengguk.wavespace.security.OpaqueTokens;
import io.github.haengguk.wavespace.security.RateLimitRule;
import io.github.haengguk.wavespace.security.RateLimiter;
import org.springframework.context.ApplicationEventPublisher;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.transaction.support.TransactionTemplate;

@Service
public class ListBannerService {

    static final String CACHE_CONTROL = "public, max-age=31536000, immutable";
    private static final String KEY_PREFIX = "banners/";
    private static final String NOT_FOUND_MESSAGE = "해당 리스트가 없습니다.";
    private static final String FORBIDDEN_MESSAGE = "리스트 작성자만 수정하거나 삭제할 수 있습니다.";

    private final MusicListRepository musicListRepository;
    private final MediaStorage mediaStorage;
    private final ListBannerImageProcessor imageProcessor;
    private final RateLimiter rateLimiter;
    private final TransactionTemplate transactionTemplate;
    private final ApplicationEventPublisher eventPublisher;
    private final long maxUploadBytes;

    public ListBannerService(MusicListRepository musicListRepository, MediaStorage mediaStorage,
            ListBannerImageProcessor imageProcessor, RateLimiter rateLimiter, TransactionTemplate transactionTemplate,
            ApplicationEventPublisher eventPublisher, MediaProperties mediaProperties) {
        this.musicListRepository = musicListRepository;
        this.mediaStorage = mediaStorage;
        this.imageProcessor = imageProcessor;
        this.rateLimiter = rateLimiter;
        this.transactionTemplate = transactionTemplate;
        this.eventPublisher = eventPublisher;
        this.maxUploadBytes = mediaProperties.maxUploadSize().toBytes();
    }

    // R2 업로드는 트랜잭션 밖에서 수행하여 DB 연결 점유 방지. 권한은 업로드 전에 선검증
    public String upload(Long listId, Long userId, byte[] bytes) {
        rateLimiter.consume(RateLimitRule.LIST_BANNER_UPLOAD_USER, String.valueOf(userId));
        verifyOwnership(listId, userId);
        if (bytes == null || bytes.length == 0) {
            throw new BusinessException(ErrorCode.BAD_REQUEST, "올릴 배너 이미지를 선택해 주세요.");
        }
        if (bytes.length > maxUploadBytes) {
            throw new BusinessException(ErrorCode.PAYLOAD_TOO_LARGE, GlobalExceptionHandler.AVATAR_TOO_LARGE_MESSAGE);
        }
        byte[] jpeg = imageProcessor.toBannerJpeg(bytes);
        String key = KEY_PREFIX + listId + "/" + OpaqueTokens.newRawToken() + ".jpg";
        mediaStorage.put(key, jpeg, ListBannerImageProcessor.CONTENT_TYPE, CACHE_CONTROL);
        try {
            transactionTemplate.executeWithoutResult(status -> replaceKey(listId, userId, key));
        } catch (RuntimeException e) {
            // DB 반영 실패 시 방금 올린 객체 즉시 회수
            mediaStorage.delete(key);
            throw e;
        }
        return key;
    }

    @Transactional
    public void remove(Long listId, Long userId) {
        replaceKey(listId, userId, null);
    }

    private void verifyOwnership(Long listId, Long userId) {
        Long ownerId = musicListRepository.findOwnerIdById(listId)
                .orElseThrow(() -> new BusinessException(ErrorCode.NOT_FOUND, NOT_FOUND_MESSAGE));
        if (!ownerId.equals(userId)) {
            throw new BusinessException(ErrorCode.FORBIDDEN, FORBIDDEN_MESSAGE);
        }
    }

    // 리스트 행 잠금으로 동시 교체 시 각 요청이 자신이 바꾼 이전 키만 삭제
    private void replaceKey(Long listId, Long userId, String key) {
        MusicList list = musicListRepository.findByIdForUpdate(listId)
                .orElseThrow(() -> new BusinessException(ErrorCode.NOT_FOUND, NOT_FOUND_MESSAGE));
        if (!list.isWrittenBy(userId)) {
            throw new BusinessException(ErrorCode.FORBIDDEN, FORBIDDEN_MESSAGE);
        }
        String previous = list.replaceBannerKey(key);
        if (previous != null) {
            eventPublisher.publishEvent(new MediaDeleteRequested(previous));
        }
    }
}
