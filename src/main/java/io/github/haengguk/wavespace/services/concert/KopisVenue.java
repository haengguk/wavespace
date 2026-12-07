package io.github.haengguk.wavespace.services.concert;

import java.math.BigDecimal;

public record KopisVenue(String facilityId, String name, String address, BigDecimal latitude, BigDecimal longitude,
        String homepageUrl) {
}
