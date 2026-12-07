package io.github.haengguk.wavespace.mail;

import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.annotation.Qualifier;
import org.springframework.stereotype.Component;
import org.springframework.transaction.event.TransactionPhase;
import org.springframework.transaction.event.TransactionalEventListener;

import java.util.concurrent.Executor;
import java.util.concurrent.RejectedExecutionException;

@Slf4j
@Component
public class MailDispatcher {

    private final MailSender mailSender;
    private final Executor executor;

    public MailDispatcher(MailSender mailSender, @Qualifier(MailConfig.MAIL_EXECUTOR) Executor executor) {
        this.mailSender = mailSender;
        this.executor = executor;
    }

    // 롤백된 요청의 토큰 메일이 나가지 않도록 커밋 뒤에만 발송
    @TransactionalEventListener(phase = TransactionPhase.AFTER_COMMIT)
    public void onMailRequested(MailRequestedEvent event) {
        try {
            executor.execute(() -> deliver(event.message()));
        } catch (RejectedExecutionException e) {
            log.warn("메일 발송 대기열이 가득 차 건너뜀");
        }
    }

    // 실패해도 사용자는 다시 보내기로 회복. 로그에는 주소·토큰·응답 본문을 남기지 않음
    void deliver(MailMessage message) {
        try {
            mailSender.send(message);
        } catch (MailDeliveryException e) {
            log.warn("메일 발송 실패: status={}", e.getStatusCode());
        } catch (RuntimeException e) {
            log.warn("메일 발송 실패: {}", e.getClass().getSimpleName());
        }
    }
}
