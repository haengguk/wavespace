package io.github.haengguk.wavespace.services.concert;

import java.util.List;

// rowCount는 걸러 내기 전 행 수. 마지막 페이지 판단에 사용
public record KopisListPage(List<KopisConcertSummary> concerts, int rowCount) {
}
