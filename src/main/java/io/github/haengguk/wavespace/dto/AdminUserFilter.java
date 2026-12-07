package io.github.haengguk.wavespace.dto;

// 관리자 회원 목록의 상태 조건. ACTIVE는 탈퇴·정지가 아닌 회원(관리자 포함)
public enum AdminUserFilter {
    ALL,
    ACTIVE,
    SUSPENDED,
    WITHDRAWN,
    ADMIN
}
