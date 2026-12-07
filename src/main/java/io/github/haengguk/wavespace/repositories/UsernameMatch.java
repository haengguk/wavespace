package io.github.haengguk.wavespace.repositories;

import jakarta.persistence.Query;

// 아이디 검색 규칙. 공개 회원 목록과 관리자 회원 검색이 같은 순서(정확히 같음 → 앞부분 → 중간 포함)를 쓰도록 한곳에 둠.
// 조각의 별칭은 u, 매개변수는 :exact·:prefix·:contains. 검색어는 소문자로 맞춘 값
final class UsernameMatch {

    static final String CONTAINS = "lower(u.username) LIKE :contains ESCAPE '\\'";
    static final String RANK = "CASE WHEN lower(u.username) = :exact THEN 0"
            + " WHEN lower(u.username) LIKE :prefix ESCAPE '\\' THEN 1 ELSE 2 END";

    private UsernameMatch() {
    }

    static String prefix(String name) {
        return escapeLike(name) + "%";
    }

    static String contains(String name) {
        return "%" + escapeLike(name) + "%";
    }

    // ranked면 순서 조각(RANK)의 매개변수까지
    static void bind(Query query, String name, boolean ranked) {
        query.setParameter("contains", contains(name));
        if (ranked) {
            query.setParameter("exact", name);
            query.setParameter("prefix", prefix(name));
        }
    }

    // %·_·\는 글자 그대로 찾음
    private static String escapeLike(String value) {
        return value.replace("\\", "\\\\").replace("%", "\\%").replace("_", "\\_");
    }
}
