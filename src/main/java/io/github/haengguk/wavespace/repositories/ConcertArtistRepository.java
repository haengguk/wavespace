package io.github.haengguk.wavespace.repositories;

import io.github.haengguk.wavespace.models.ConcertArtist;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.time.LocalDate;
import java.util.Collection;
import java.util.List;

public interface ConcertArtistRepository extends JpaRepository<ConcertArtist, Long> {

    List<ConcertArtist> findByConcertIdIn(Collection<Long> concertIds);

    // 화면에 보이는 연결만. 공연 카드 한 페이지의 아티스트를 쿼리 한 번으로
    @Query("""
            select link from ConcertArtist link join fetch link.artist artist
            where link.concert.id in :concertIds and link.status = CONFIRMED
            order by artist.name, artist.id
            """)
    List<ConcertArtist> findConfirmedByConcertIds(@Param("concertIds") Collection<Long> concertIds);

    @Query("""
            select link from ConcertArtist link join fetch link.concert concert
            where link.artist.id = :artistId and link.status = CONFIRMED
              and concert.catalogStatus = ACTIVE and concert.endDate >= :since
            """)
    List<ConcertArtist> findConfirmedOfArtist(@Param("artistId") Long artistId, @Param("since") LocalDate since);
}
