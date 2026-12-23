package io.github.haengguk.wavespace.security;

import java.time.Duration;

// 규칙별 한도와 창 길이. 키 종류(IP, 입력 아이디)는 호출하는 쪽에서 정함
public enum RateLimitRule {

    LOGIN_ATTEMPT_IP(20, Duration.ofMinutes(10)),
    LOGIN_FAILURE_ACCOUNT(5, Duration.ofMinutes(15)),
    // 비밀번호 변경·이메일 변경·탈퇴의 현재 비밀번호 확인 실패. 키는 회원 번호
    PASSWORD_CONFIRM_USER(5, Duration.ofMinutes(15)),
    SIGNUP_IP(5, Duration.ofHours(1)),
    REFRESH_IP(60, Duration.ofMinutes(1)),
    // 인증 재발송·이메일 변경·계정 찾기가 함께 쓰는 한도. 대상 주소별 한도는 남의 주소로 메일을 퍼붓는 것을 막음
    MAIL_IP(5, Duration.ofHours(1)),
    MAIL_TARGET(3, Duration.ofHours(1)),
    SOCIAL_START_IP(30, Duration.ofMinutes(10)),
    // 연결 티켓은 메모리 캐시에 쌓이므로 사용자별로 발급 횟수를 제한
    SOCIAL_LINK_TICKET_USER(10, Duration.ofMinutes(10)),
    // 신고 남용으로 관리자 대기열이 묻히지 않도록 사용자별 제한
    REPORT_USER(20, Duration.ofHours(1)),
    // 에지 함수와 공유 봇이 같은 출구 IP로 들어올 수 있어 분당 한도를 넉넉히 두고, 응답은 에지에서 캐시
    OG_PREVIEW_IP(120, Duration.ofMinutes(1)),
    // 공개 경로가 setlist.fm 일일 호출 예산을 쓰므로 캐시 적중도 같은 한도로 셈
    SETLIST_IP(30, Duration.ofMinutes(1)),
    // YouTube 검색은 서비스 전체가 하루 100회뿐이라 한 사람이 다 쓰지 못하게 제한.
    // 저장된 영상으로 답한 요청과 하루 횟수를 다 쓴 동안의 요청은 세지 않음
    YOUTUBE_SEARCH_IP(20, Duration.ofDays(1)),
    // 회원 검색·목록은 공개라 아이디를 한꺼번에 긁어 가지 못하도록 제한. 팔레트 입력마다 한 번씩 셈
    USER_SEARCH_IP(60, Duration.ofMinutes(1)),
    // 사진 업로드마다 R2 쓰기 요청(유료 한도)과 이미지 디코드 비용이 들어 사용자별 제한
    AVATAR_UPLOAD_USER(10, Duration.ofHours(1)),
    // 리스트 배너 업로드 R2 쓰기·디코드 보호용 사용자별 제한
    LIST_BANNER_UPLOAD_USER(10, Duration.ofHours(1));

    private final int limit;
    private final Duration window;

    RateLimitRule(int limit, Duration window) {
        this.limit = limit;
        this.window = window;
    }

    public int limit() {
        return limit;
    }

    public Duration window() {
        return window;
    }
}
