package io.github.haengguk.wavespace.media;

import io.github.haengguk.wavespace.exceptions.BusinessException;
import io.github.haengguk.wavespace.exceptions.ErrorCode;
import org.junit.jupiter.api.Test;
import org.springframework.util.unit.DataSize;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatCode;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

class MediaConfigTests {

    private final MediaConfig config = new MediaConfig();

    @Test
    void 꺼져_있으면_업로드는_503이고_삭제는_아무것도_하지_않는다() {
        MediaStorage storage = config.mediaStorage(properties(false, "", "", "", ""));

        assertThat(storage).isInstanceOf(DisabledMediaStorage.class);
        assertThatThrownBy(() -> storage.put("avatars/1/a.jpg", new byte[]{1}, "image/jpeg", "public"))
                .isInstanceOf(BusinessException.class)
                .hasMessage("프로필 사진 업로드를 지금 사용할 수 없습니다.")
                .extracting("errorCode").isEqualTo(ErrorCode.EXTERNAL_API_UNAVAILABLE);
        assertThatCode(() -> storage.delete("avatars/1/a.jpg")).doesNotThrowAnyException();
    }

    @Test
    void 켜_두고_값을_빠뜨리면_시작하지_않는다() {
        assertThatThrownBy(() -> config.mediaStorage(properties(true, "account", "key", "", "wavespace-media")))
                .isInstanceOf(IllegalStateException.class)
                .hasMessageContaining("R2_MEDIA_SECRET_ACCESS_KEY");
    }

    @Test
    void 값이_모두_있으면_R2_저장소를_만든다() throws Exception {
        MediaStorage storage = config.mediaStorage(properties(true, "account", "key", "secret", "wavespace-media"));

        assertThat(storage).isInstanceOf(R2MediaStorage.class);
        ((R2MediaStorage) storage).close();
    }

    private static MediaProperties properties(boolean enabled, String accountId, String accessKeyId,
            String secretAccessKey, String bucket) {
        return new MediaProperties(enabled, accountId, accessKeyId, secretAccessKey, bucket, DataSize.ofMegabytes(2));
    }
}
