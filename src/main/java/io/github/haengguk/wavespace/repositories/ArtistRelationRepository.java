package io.github.haengguk.wavespace.repositories;

import io.github.haengguk.wavespace.models.ArtistRelation;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.util.List;

public interface ArtistRelationRepository extends JpaRepository<ArtistRelation, Long> {

    @Query("select r from ArtistRelation r where r.artist.id = :artistId order by r.relation asc, r.position asc")
    List<ArtistRelation> findByArtistIdOrdered(@Param("artistId") Long artistId);

    // 통째 교체 전에 먼저 지움. 같은 대상을 다시 넣을 때 유니크 충돌이 나지 않도록 삽입보다 먼저 반영
    @Modifying(flushAutomatically = true, clearAutomatically = false)
    @Query("delete from ArtistRelation r where r.artist.id = :artistId")
    int deleteByArtistId(@Param("artistId") Long artistId);
}
