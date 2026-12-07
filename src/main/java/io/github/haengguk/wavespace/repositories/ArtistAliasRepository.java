package io.github.haengguk.wavespace.repositories;

import io.github.haengguk.wavespace.dto.MatchableAlias;
import io.github.haengguk.wavespace.models.ArtistAlias;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;

import java.util.List;

public interface ArtistAliasRepository extends JpaRepository<ArtistAlias, Long> {

    List<ArtistAlias> findByArtistId(Long artistId);

    boolean existsByArtistIdAndNormalized(Long artistId, String normalized);

    @Query("""
            select new io.github.haengguk.wavespace.dto.MatchableAlias(
                artist.id, artist.musicbrainzId, alias.alias, alias.normalized, alias.source)
            from ArtistAlias alias join alias.artist artist
            """)
    List<MatchableAlias> findAllForMatching();
}
