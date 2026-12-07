package io.github.haengguk.wavespace.repositories;

import io.github.haengguk.wavespace.models.ConcertVenue;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.Optional;

public interface ConcertVenueRepository extends JpaRepository<ConcertVenue, Long> {

    Optional<ConcertVenue> findByKopisFacilityId(String kopisFacilityId);
}
