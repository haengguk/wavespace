package io.github.haengguk.wavespace.mail;

import lombok.extern.slf4j.Slf4j;

import java.util.ArrayList;
import java.util.List;
import java.util.concurrent.ConcurrentLinkedDeque;

// 로컬·테스트용. 보낸 메일을 메모리에 모으고, 로컬 프로필에서만 본문(링크 포함)을 로그로 출력
@Slf4j
public class LoggingMailSender implements MailSender {

    static final int MAX_KEPT = 100;

    private final boolean printBody;
    private final ConcurrentLinkedDeque<MailMessage> sent = new ConcurrentLinkedDeque<>();

    public LoggingMailSender(boolean printBody) {
        this.printBody = printBody;
    }

    @Override
    public void send(MailMessage message) {
        sent.addLast(message);
        while (sent.size() > MAX_KEPT) {
            sent.pollFirst();
        }
        if (printBody) {
            log.info("[로컬 메일] 받는 사람={} 제목={}\n{}", message.to(), message.subject(), message.text());
        } else {
            log.info("메일 발송 생략(log 제공자): 제목={}", message.subject());
        }
    }

    public List<MailMessage> sentMessages() {
        return new ArrayList<>(sent);
    }

    public void clear() {
        sent.clear();
    }
}
