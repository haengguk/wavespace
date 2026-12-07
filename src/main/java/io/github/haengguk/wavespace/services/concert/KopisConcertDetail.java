package io.github.haengguk.wavespace.services.concert;

import io.github.haengguk.wavespace.models.ConcertDetails;
import io.github.haengguk.wavespace.models.ConcertListing;

// listing의 시설명은 "시설 (관)"으로 정리한 값
public record KopisConcertDetail(String kopisId, ConcertListing listing, String facilityId, ConcertDetails details) {
}
