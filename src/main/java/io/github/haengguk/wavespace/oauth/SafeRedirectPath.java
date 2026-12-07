package io.github.haengguk.wavespace.oauth;

// 로그인 뒤 돌아갈 경로. 오픈 리디렉션을 막기 위해 같은 사이트 안의 상대 경로만 허용
public final class SafeRedirectPath {

    public static final String DEFAULT_PATH = "/";
    private static final int MAX_LENGTH = 512;

    private SafeRedirectPath() {
    }

    public static String sanitize(String candidate) {
        if (candidate == null || candidate.isEmpty() || candidate.length() > MAX_LENGTH) {
            return DEFAULT_PATH;
        }
        // "/"로 시작해야 하고, "//"나 "/\"는 브라우저가 외부 주소(스킴 상대 URL)로 해석
        if (candidate.charAt(0) != '/') {
            return DEFAULT_PATH;
        }
        if (candidate.length() > 1 && (candidate.charAt(1) == '/' || candidate.charAt(1) == '\\')) {
            return DEFAULT_PATH;
        }
        for (int i = 0; i < candidate.length(); i++) {
            char c = candidate.charAt(i);
            // 역슬래시는 일부 브라우저가 슬래시로 바꾸고, 제어 문자는 헤더 분리에 악용될 수 있음
            if (c == '\\' || c < 0x20 || c == 0x7f) {
                return DEFAULT_PATH;
            }
        }
        return candidate;
    }
}
