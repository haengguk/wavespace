package io.github.haengguk.wavespace.dto;

import java.util.List;

// page는 0부터. 전체 개수는 요약 통계가 따로 주므로 count 쿼리 없이 다음 페이지 여부(last)만.
// 목록 필드 이름은 다른 리뷰 페이지 응답과 같은 content·last
public record ReviewPageResponseDto(
        List<ReviewResponseDto> content,
        int page,
        int size,
        boolean last) {
}
