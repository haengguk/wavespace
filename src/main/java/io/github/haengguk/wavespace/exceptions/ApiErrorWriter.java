package io.github.haengguk.wavespace.exceptions;

import jakarta.servlet.http.HttpServletResponse;
import org.springframework.http.MediaType;

import java.io.IOException;
import java.nio.charset.StandardCharsets;

// 시큐리티 필터 단계에서는 컨트롤러 어드바이스가 동작하지 않아 같은 오류 형식을 직접 기록
public final class ApiErrorWriter {

    private ApiErrorWriter() {
    }

    public static void write(HttpServletResponse response, ErrorCode errorCode, String message) throws IOException {
        response.setStatus(errorCode.getStatus().value());
        response.setContentType(MediaType.APPLICATION_JSON_VALUE);
        response.setCharacterEncoding(StandardCharsets.UTF_8.name());
        String body = """
                {"code":"%s","message":"%s"}
                """.formatted(errorCode.name(), message).trim();
        response.getWriter().write(body);
    }
}
