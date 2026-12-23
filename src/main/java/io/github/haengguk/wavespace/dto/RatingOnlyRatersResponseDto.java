package io.github.haengguk.wavespace.dto;

import java.util.List;

// 글 없이 별점만 남긴 사람. content는 최근에 남긴 순서.
// lead는 줄에 이름을 보일 한 사람으로, 조회한 회원이 팔로우한 사람 우선. 첫 페이지에만 있고 보일 이름이 없으면 null.
// withdrawnCount는 totalCount에는 있지만 content에는 없는 탈퇴 회원 수
public record RatingOnlyRatersResponseDto(
        RaterResponseDto lead,
        long totalCount,
        long withdrawnCount,
        List<RaterResponseDto> content,
        int page,
        int size,
        boolean last) {
}
