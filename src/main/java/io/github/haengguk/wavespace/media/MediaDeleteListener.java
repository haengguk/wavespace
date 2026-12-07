package io.github.haengguk.wavespace.media;

import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.annotation.Qualifier;
import org.springframework.stereotype.Component;
import org.springframework.transaction.event.TransactionPhase;
import org.springframework.transaction.event.TransactionalEventListener;

import java.util.concurrent.Executor;
import java.util.concurrent.RejectedExecutionException;

@Slf4j
@Component
public class MediaDeleteListener {

    private final MediaStorage mediaStorage;
    private final Executor executor;

    public MediaDeleteListener(MediaStorage mediaStorage, @Qualifier(MediaConfig.MEDIA_EXECUTOR) Executor executor) {
        this.mediaStorage = mediaStorage;
        this.executor = executor;
    }

    // 롤백되면 DB가 아직 이전 키를 가리키므로 커밋 뒤에만 삭제
    @TransactionalEventListener(phase = TransactionPhase.AFTER_COMMIT)
    public void onDeleteRequested(MediaDeleteRequested event) {
        try {
            executor.execute(() -> mediaStorage.delete(event.key()));
        } catch (RejectedExecutionException e) {
            log.warn("사진 삭제 대기열이 가득 차 건너뜀");
        }
    }
}
