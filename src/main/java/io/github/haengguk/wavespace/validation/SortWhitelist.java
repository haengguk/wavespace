package io.github.haengguk.wavespace.validation;

import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Pageable;
import org.springframework.data.domain.Sort;

import java.util.List;
import java.util.Set;

// 목록 API가 받는 sort를 응답에 공개된 속성으로 제한.
// 그대로 넘기면 user.password처럼 연결된 회원의 숨은 값으로도 정렬되어 순서로 값을 유추할 수 있고, 없는 속성은 500
public final class SortWhitelist {

    private final Sort fallback;
    private final Set<String> properties;

    private SortWhitelist(Sort fallback, Set<String> properties) {
        this.fallback = fallback;
        this.properties = properties;
    }

    public static SortWhitelist of(Sort fallback, String... properties) {
        return new SortWhitelist(fallback, Set.of(properties));
    }

    // 허용하지 않은 정렬은 버리고, 남는 것이 없으면 기본 정렬. 숫자 속성에서 조회가 실패하는 ignorecase도 제외
    public Pageable apply(Pageable pageable) {
        List<Sort.Order> allowed = pageable.getSort().stream()
                .filter(order -> properties.contains(order.getProperty()))
                .map(order -> new Sort.Order(order.getDirection(), order.getProperty()))
                .toList();
        return PageRequest.of(pageable.getPageNumber(), pageable.getPageSize(),
                allowed.isEmpty() ? fallback : Sort.by(allowed));
    }
}
