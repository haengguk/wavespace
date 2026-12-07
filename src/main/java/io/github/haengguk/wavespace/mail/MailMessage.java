package io.github.haengguk.wavespace.mail;

// 한국어 텍스트 본문과 간단한 HTML 본문을 함께 보냄
public record MailMessage(String to, String subject, String text, String html) {

    // 본문에 토큰 링크가 들어 있으므로 로그에 통째로 남지 않도록 함
    @Override
    public String toString() {
        return "MailMessage[subject=" + subject + "]";
    }
}
