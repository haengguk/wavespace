package io.github.haengguk.wavespace.security;

import jakarta.servlet.http.HttpServletRequest;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Component;

// 헤더는 VM 포트가 닫혀 있고 Cloudflare Tunnel로만 들어오는 배포에서만 믿을 수 있음.
// 직접 노출된 서버에서 헤더를 설정하면 요청자가 IP를 위조해 횟수 제한을 피할 수 있음.
@Component
public class ClientIpResolver {

    private static final int MAX_LENGTH = 64;

    private final String headerName;

    public ClientIpResolver(@Value("${app.security.client-ip-header:}") String headerName) {
        this.headerName = headerName == null ? "" : headerName.trim();
    }

    public String resolve(HttpServletRequest request) {
        if (!headerName.isEmpty()) {
            String value = request.getHeader(headerName);
            if (value != null) {
                // X-Forwarded-For처럼 쉼표로 이어진 값은 가장 앞 주소만 사용
                String first = value.split(",", 2)[0].trim();
                if (!first.isEmpty()) {
                    return first.length() <= MAX_LENGTH ? first : first.substring(0, MAX_LENGTH);
                }
            }
        }
        return request.getRemoteAddr();
    }
}
