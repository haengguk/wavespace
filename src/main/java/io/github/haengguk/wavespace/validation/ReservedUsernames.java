package io.github.haengguk.wavespace.validation;

import java.util.Locale;
import java.util.Set;

// 운영자 사칭과 화면 경로 혼동을 막는 예약 이름. 새로 정하거나 바꿀 때만 검사하고 기존 회원 값은 그대로 인정
public final class ReservedUsernames {

    private static final Set<String> RESERVED = Set.of(
            "admin", "administrator", "root", "system", "support", "help", "official", "wavespace",
            "null", "undefined", "me",
            "관리자", "운영자", "운영팀", "웨이브스페이스");

    private ReservedUsernames() {
    }

    public static boolean isReserved(String username) {
        return username != null && RESERVED.contains(username.toLowerCase(Locale.ROOT));
    }
}
