package io.github.haengguk.wavespace.repositories;

import io.github.haengguk.wavespace.dto.MatchableAlias;
import io.github.haengguk.wavespace.models.ArtistAlias;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.util.List;

public interface ArtistAliasRepository extends JpaRepository<ArtistAlias, Long> {

    List<ArtistAlias> findByArtistId(Long artistId);

    boolean existsByArtistIdAndNormalized(Long artistId, String normalized);

    // 한 아티스트에 같은 정규화 값은 하나뿐이라 아티스트마다 한 줄
    @Query("""
            select alias from ArtistAlias alias join fetch alias.artist artist
            where alias.normalized = :normalized
            order by artist.id
            """)
    List<ArtistAlias> findByNormalizedWithArtist(@Param("normalized") String normalized);

    @Query("""
            select new io.github.haengguk.wavespace.dto.MatchableAlias(
                artist.id, artist.musicbrainzId, alias.alias, alias.normalized, alias.source)
            from ArtistAlias alias join alias.artist artist
            """)
    List<MatchableAlias> findAllForMatching();
}
