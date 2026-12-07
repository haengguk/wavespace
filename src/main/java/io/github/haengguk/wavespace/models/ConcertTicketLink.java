package io.github.haengguk.wavespace.models;

import jakarta.persistence.Column;
import jakarta.persistence.Embeddable;

// KOPIS가 알려 준 예매처. 이름 없이 주소만 오는 경우도 있음
@Embeddable
public record ConcertTicketLink(
        @Column(length = 100) String name,
        @Column(nullable = false, length = 1000) String url) {
}
