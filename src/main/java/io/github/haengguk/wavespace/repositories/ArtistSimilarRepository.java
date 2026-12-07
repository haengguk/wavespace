package io.github.haengguk.wavespace.repositories;

import io.github.haengguk.wavespace.models.ArtistSimilar;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.util.List;

public interface ArtistSimilarRepository extends JpaRepository<ArtistSimilar, Long> {

    // 우리 아티스트로 연결된 것만 점수 순. 사진 고르는 데 쓰는 아티스트 행을 함께 읽음
    @Query("""
            select s from ArtistSimilar s
            join fetch s.similarArtist
            where s.artist.id = :artistId
            order by s.position asc
            """)
    List<ArtistSimilar> findLinkedByArtistId(@Param("artistId") Long artistId, Pageable pageable);

    // 통째 교체 전에 먼저 지움. 같은 대상을 다시 넣을 때 유니크 충돌이 나지 않도록 삽입보다 먼저 반영
    @Modifying(flushAutomatically = true)
    @Query("delete from ArtistSimilar s where s.artist.id = :artistId")
    int deleteByArtistId(@Param("artistId") Long artistId);
}
