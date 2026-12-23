package io.github.haengguk.wavespace.validation;

import java.util.List;
import java.util.Locale;
import java.util.Set;

// 운영자 사칭과 화면 경로 혼동을 막는 예약 이름. 새로 정하거나 바꿀 때만 검사하고 기존 회원 값은 그대로 인정
public final class ReservedUsernames {

    // 화면 경로나 빈 값으로 읽히는 말. 똑같은 이름만 금지
    private static final Set<String> EXACT = Set.of("null", "undefined", "me", "help");
    // 밑줄이나 숫자를 붙여도(admin_1) 금지. badminton처럼 안에 들어 있기만 한 이름은 허용
    private static final Set<String> OFFICIAL_ROLES = Set.of(
            "admin", "administrator", "root", "system", "support", "official");
    // 앞뒤에 무엇을 붙여도 운영자로 읽히는 말
    private static final List<String> ANYWHERE = List.of("wavespace", "웨이브스페이스", "운영자", "운영팀", "관리자");

    private ReservedUsernames() {
    }

    public static boolean isReserved(String username) {
        if (username == null) {
            return false;
        }
        String lower = username.toLowerCase(Locale.ROOT);
        String plain = lower.replace("_", "");
        // 닮은 숫자로 바꾼 이름(w4vespace)과 숫자를 끼운 이름(wave1space) 모두 확인
        return EXACT.contains(lower) || List.of(plain, unmaskDigits(plain), plain.replaceAll("[0-9]", "")).stream()
                .anyMatch(name -> OFFICIAL_ROLES.contains(name) || ANYWHERE.stream().anyMatch(name::contains));
    }

    private static String unmaskDigits(String name) {
        return name.replace('0', 'o').replace('1', 'i').replace('3', 'e').replace('4', 'a').replace('5', 's');
    }
}
