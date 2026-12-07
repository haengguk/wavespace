package io.github.haengguk.wavespace.mail;

import io.github.haengguk.wavespace.models.EmailTokenPurpose;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Component;
import org.springframework.web.util.HtmlUtils;

import java.net.URI;
import java.time.Duration;

// 인증·계정 찾기 메일 본문. 추적 이미지나 외부 이미지는 넣지 않고, 사용자 입력은 HTML에서 이스케이프
@Component
public class AuthMailComposer {

    private static final String VERIFY_PATH = "/verify-email";
    private static final String RESET_PATH = "/reset-password";
    // 재설정 메일은 인증된 주소로만 가므로 설정한 비밀번호로 이 주소 로그인 가능
    private static final String SOCIAL_ONLY_ACCOUNT =
            "소셜 로그인으로 가입한 계정입니다. 비밀번호를 설정하면 이 이메일 주소로도 로그인할 수 있습니다.";

    private final String siteName;
    private final String frontendBaseUrl;

    public AuthMailComposer(
            @Value("${app.site-name:Wavespace}") String siteName,
            @Value("${app.frontend-base-url:http://localhost:5173}") String frontendBaseUrl) {
        this.siteName = siteName;
        this.frontendBaseUrl = normalizeBaseUrl(frontendBaseUrl);
    }

    public MailMessage verification(String to, String rawToken) {
        String link = link(VERIFY_PATH, rawToken);
        String validity = describe(EmailTokenPurpose.VERIFY_EMAIL.ttl());
        String text = """
                안녕하세요, %s입니다.

                아래 링크를 열어 이메일 인증을 완료해 주세요. 링크는 %s 동안만 유효합니다.

                %s

                직접 요청하지 않았다면 이 메일을 무시해 주세요.
                """.formatted(siteName, validity, link);
        String html = page("이메일 인증",
                paragraph("아래 버튼을 눌러 이메일 인증을 완료해 주세요. 링크는 %s 동안만 유효합니다."
                        .formatted(esc(validity)))
                        + button(link, "이메일 인증하기")
                        + paragraph("버튼이 열리지 않으면 아래 주소를 브라우저에 붙여 넣어 주세요.")
                        + plainLink(link)
                        + paragraph("직접 요청하지 않았다면 이 메일을 무시해 주세요."));
        return new MailMessage(to, "[" + siteName + "] 이메일 인증", text, html);
    }

    // 로그인 아이디가 없는 소셜 전용 계정은 아이디 대신 가입 방식을 안내
    public MailMessage passwordReset(String to, String loginId, String rawToken) {
        String link = link(RESET_PATH, rawToken);
        String validity = describe(EmailTokenPurpose.RESET_PASSWORD.ttl());
        String account = loginId == null ? SOCIAL_ONLY_ACCOUNT : "아이디: " + loginId;
        String text = """
                %s 아이디·비밀번호 찾기 요청을 받았습니다.

                %s

                비밀번호를 다시 설정하려면 아래 링크를 열어 주세요. 링크는 %s 동안만 유효하고 한 번만 사용할 수 있습니다.

                %s

                직접 요청하지 않았다면 이 메일을 무시해 주세요. 비밀번호는 바뀌지 않습니다.
                """.formatted(siteName, account, validity, link);
        String accountHtml = loginId == null ? esc(SOCIAL_ONLY_ACCOUNT)
                : "아이디: <strong>%s</strong>".formatted(esc(loginId));
        String html = page("아이디·비밀번호 찾기",
                paragraph(accountHtml)
                        + paragraph("비밀번호를 다시 설정하려면 아래 버튼을 눌러 주세요. 링크는 %s 동안만 유효하고 한 번만 사용할 수 있습니다."
                                .formatted(esc(validity)))
                        + button(link, "비밀번호 재설정하기")
                        + paragraph("버튼이 열리지 않으면 아래 주소를 브라우저에 붙여 넣어 주세요.")
                        + plainLink(link)
                        + paragraph("직접 요청하지 않았다면 이 메일을 무시해 주세요. 비밀번호는 바뀌지 않습니다."));
        return new MailMessage(to, "[" + siteName + "] 아이디·비밀번호 찾기", text, html);
    }

    private String link(String path, String rawToken) {
        return frontendBaseUrl + path + "?token=" + rawToken;
    }

    private String page(String heading, String body) {
        return "<!doctype html><html lang=\"ko\"><head><meta charset=\"utf-8\"></head>"
                + "<body style=\"margin:0;padding:24px;background:#f6f6f6;font-family:sans-serif;color:#222\">"
                + "<div style=\"max-width:480px;margin:0 auto;padding:24px;background:#fff;border-radius:8px\">"
                + "<p style=\"margin:0 0 16px;font-size:14px;color:#666\">" + esc(siteName) + "</p>"
                + "<h1 style=\"margin:0 0 16px;font-size:20px\">" + esc(heading) + "</h1>"
                + body
                + "</div></body></html>";
    }

    private String paragraph(String htmlContent) {
        return "<p style=\"margin:0 0 16px;font-size:15px;line-height:1.6\">" + htmlContent + "</p>";
    }

    private String button(String link, String label) {
        return "<p style=\"margin:0 0 16px\"><a href=\"" + esc(link) + "\" style=\"display:inline-block;"
                + "padding:12px 20px;background:#222;color:#fff;text-decoration:none;border-radius:6px;"
                + "font-size:15px\">" + esc(label) + "</a></p>";
    }

    private String plainLink(String link) {
        return "<p style=\"margin:0 0 16px;font-size:13px;word-break:break-all;color:#555\">" + esc(link) + "</p>";
    }

    private static String esc(String value) {
        return HtmlUtils.htmlEscape(value);
    }

    private static String describe(Duration ttl) {
        return ttl.toHours() >= 1 ? ttl.toHours() + "시간" : ttl.toMinutes() + "분";
    }

    // 링크는 http(s) 주소만 허용하고 끝의 슬래시는 제거
    private static String normalizeBaseUrl(String value) {
        URI uri = URI.create(value.trim());
        String scheme = uri.getScheme();
        if (uri.getHost() == null || scheme == null || !(scheme.equals("http") || scheme.equals("https"))) {
            throw new IllegalStateException("app.frontend-base-url은 http(s) 주소여야 합니다.");
        }
        String normalized = uri.toString();
        return normalized.endsWith("/") ? normalized.substring(0, normalized.length() - 1) : normalized;
    }
}
