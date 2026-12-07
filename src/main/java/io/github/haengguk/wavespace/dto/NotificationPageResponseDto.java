package io.github.haengguk.wavespace.dto;

import java.util.List;

// 커서 기반 페이지. 다음 페이지가 없으면 nextCursor는 null
public record NotificationPageResponseDto(List<NotificationResponseDto> items, Long nextCursor) {
}
