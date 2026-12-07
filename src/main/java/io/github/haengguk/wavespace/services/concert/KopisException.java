package io.github.haengguk.wavespace.services.concert;

// KOPIS가 HTTP 200 본문의 결과 코드로 알린 오류, 또는 해석할 수 없는 응답
public class KopisException extends RuntimeException {

    static final String KEY_NOT_REGISTERED = "02";

    private final String code;

    public KopisException(String code, String message) {
        super(message);
        this.code = code;
    }

    public KopisException(String message, Throwable cause) {
        super(message, cause);
        this.code = null;
    }

    public String code() {
        return code;
    }

    public boolean keyProblem() {
        return KEY_NOT_REGISTERED.equals(code);
    }
}
