package io.github.haengguk.wavespace.repositories;

import io.github.haengguk.wavespace.models.ArtistDigTrack;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.util.List;

public interface ArtistDigTrackRepository extends JpaRepository<ArtistDigTrack, Long> {

    @Query("""
            select track from ArtistDigTrack track
            join fetch track.song
            where track.artist.id = :artistId
            order by track.position asc
            """)
    List<ArtistDigTrack> findByArtistIdWithSong(@Param("artistId") Long artistId);

    // 통째 교체 전에 먼저 지움. 같은 순위·곡을 다시 넣을 때 유니크 충돌이 나지 않도록 삽입보다 먼저 반영
    @Modifying(flushAutomatically = true)
    @Query("delete from ArtistDigTrack track where track.artist.id = :artistId")
    int deleteByArtistId(@Param("artistId") Long artistId);
}
