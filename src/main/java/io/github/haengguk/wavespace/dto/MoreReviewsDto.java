package io.github.haengguk.wavespace.dto;

import java.time.LocalDate;
import java.util.List;

// 한 사람이 하루에 쓴 글 리뷰 가운데 목록에 다 싣지 않고 접어 둔 나머지. 마지막으로 보인 리뷰에 붙음.
// afterReviewId보다 먼저 쓴 리뷰가 접힌 것이고, items는 그중 최근 몇 개
public record MoreReviewsDto<T>(LocalDate date, long count, Long afterReviewId, List<T> items) {
}
