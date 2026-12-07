package io.github.haengguk.wavespace.services;

import io.github.haengguk.wavespace.models.PreferredGenre;
import io.github.haengguk.wavespace.models.RankingSort;
import io.github.haengguk.wavespace.models.ReviewSubjectType;

// 캐시 키. year와 decade는 같은 범위면 같은 키가 되도록 연도 범위로 바꿔 담음. 연도 필터가 없으면 둘 다 null.
// 아티스트는 연도·장르가 없어 둘 다 비운 키 하나로 모임
record RankingCondition(ReviewSubjectType type, RankingSort sort, Integer yearFrom, Integer yearTo,
        PreferredGenre genre) {
}
