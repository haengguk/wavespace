package io.github.haengguk.wavespace.services;

import io.github.haengguk.wavespace.exceptions.BusinessException;
import io.github.haengguk.wavespace.exceptions.ErrorCode;
import io.github.haengguk.wavespace.media.MediaDeleteRequested;
import io.github.haengguk.wavespace.media.MediaProperties;
import io.github.haengguk.wavespace.media.MediaStorage;
import io.github.haengguk.wavespace.models.MusicList;
import io.github.haengguk.wavespace.models.User;
import io.github.haengguk.wavespace.repositories.MusicListRepository;
import io.github.haengguk.wavespace.security.RateLimitRule;
import io.github.haengguk.wavespace.security.RateLimiter;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.mockito.ArgumentCaptor;
import org.springframework.context.ApplicationEventPublisher;
import org.springframework.test.util.ReflectionTestUtils;
import org.springframework.transaction.TransactionStatus;
import org.springframework.transaction.support.TransactionTemplate;
import org.springframework.util.unit.DataSize;

import javax.imageio.ImageIO;
import java.awt.image.BufferedImage;
import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.util.Optional;
import java.util.function.Consumer;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.doAnswer;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

class ListBannerServiceTests {

    private MusicListRepository musicListRepository;
    private MediaStorage mediaStorage;
    private RateLimiter rateLimiter;
    private TransactionTemplate transactionTemplate;
    private ApplicationEventPublisher eventPublisher;
    private ListBannerService service;

    @BeforeEach
    void setUp() {
        musicListRepository = mock(MusicListRepository.class);
        mediaStorage = mock(MediaStorage.class);
        rateLimiter = mock(RateLimiter.class);
        transactionTemplate = mock(TransactionTemplate.class);
        eventPublisher = mock(ApplicationEventPublisher.class);
        doAnswer(invocation -> {
            @SuppressWarnings("unchecked")
            Consumer<TransactionStatus> action = invocation.getArgument(0);
            action.accept(mock(TransactionStatus.class));
            return null;
        }).when(transactionTemplate).executeWithoutResult(any());

        MediaProperties properties = new MediaProperties(false, null, null, null, null, DataSize.ofMegabytes(2));
        service = new ListBannerService(musicListRepository, mediaStorage, new ListBannerImageProcessor(),
                rateLimiter, transactionTemplate, eventPublisher, properties);
    }

    @Test
    void 배너를_올리면_R2에_저장하고_이전_키_삭제_이벤트를_발행한다() throws IOException {
        MusicList list = listOwnedBy(10L, 1L);
        list.replaceBannerKey("banners/10/old.jpg");
        when(musicListRepository.findOwnerIdById(10L)).thenReturn(Optional.of(1L));
        when(musicListRepository.findByIdForUpdate(10L)).thenReturn(Optional.of(list));

        String key = service.upload(10L, 1L, png(320, 180));

        assertThat(key).matches("banners/10/[A-Za-z0-9_-]{43}\\.jpg");
        assertThat(list.getBannerKey()).isEqualTo(key);
        verify(rateLimiter).consume(RateLimitRule.LIST_BANNER_UPLOAD_USER, "1");
        verify(mediaStorage).put(eq(key), any(byte[].class), eq("image/jpeg"), eq(ListBannerService.CACHE_CONTROL));
        ArgumentCaptor<MediaDeleteRequested> event = ArgumentCaptor.forClass(MediaDeleteRequested.class);
        verify(eventPublisher).publishEvent(event.capture());
        assertThat(event.getValue().key()).isEqualTo("banners/10/old.jpg");
    }

    @Test
    void 다른_사용자는_업로드_전에_차단되어_저장소를_부르지_않는다() throws IOException {
        when(musicListRepository.findOwnerIdById(10L)).thenReturn(Optional.of(1L));

        assertThatThrownBy(() -> service.upload(10L, 2L, png(320, 180)))
                .isInstanceOf(BusinessException.class)
                .extracting("errorCode").isEqualTo(ErrorCode.FORBIDDEN);

        verify(mediaStorage, never()).put(anyString(), any(), anyString(), anyString());
    }

    @Test
    void DB_반영이_실패하면_방금_올린_배너_객체를_삭제한다() throws IOException {
        when(musicListRepository.findOwnerIdById(10L)).thenReturn(Optional.of(1L));
        when(musicListRepository.findByIdForUpdate(10L)).thenReturn(Optional.empty());

        assertThatThrownBy(() -> service.upload(10L, 1L, png(320, 180)))
                .isInstanceOf(BusinessException.class)
                .extracting("errorCode").isEqualTo(ErrorCode.NOT_FOUND);

        ArgumentCaptor<String> key = ArgumentCaptor.forClass(String.class);
        verify(mediaStorage).put(key.capture(), any(byte[].class), anyString(), anyString());
        verify(mediaStorage).delete(key.getValue());
    }

    @Test
    void 배너를_삭제하면_키를_비우고_삭제_이벤트를_발행한다() {
        MusicList list = listOwnedBy(10L, 1L);
        list.replaceBannerKey("banners/10/current.jpg");
        when(musicListRepository.findByIdForUpdate(10L)).thenReturn(Optional.of(list));

        service.remove(10L, 1L);

        assertThat(list.getBannerKey()).isNull();
        ArgumentCaptor<MediaDeleteRequested> event = ArgumentCaptor.forClass(MediaDeleteRequested.class);
        verify(eventPublisher).publishEvent(event.capture());
        assertThat(event.getValue().key()).isEqualTo("banners/10/current.jpg");
    }

    private static MusicList listOwnedBy(Long listId, Long userId) {
        User owner = new User("owner", "encoded");
        ReflectionTestUtils.setField(owner, "id", userId);
        MusicList list = new MusicList(owner, "내 리스트", null, false, false);
        ReflectionTestUtils.setField(list, "id", listId);
        return list;
    }

    private static byte[] png(int width, int height) throws IOException {
        ByteArrayOutputStream out = new ByteArrayOutputStream();
        ImageIO.write(new BufferedImage(width, height, BufferedImage.TYPE_INT_RGB), "png", out);
        return out.toByteArray();
    }
}
