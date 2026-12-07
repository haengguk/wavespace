package io.github.haengguk.wavespace.services.catalog;

import io.github.haengguk.wavespace.dto.ArtistSeed;
import io.github.haengguk.wavespace.models.Artist;
import io.github.haengguk.wavespace.models.ArtistAlias;
import io.github.haengguk.wavespace.models.ArtistAliasSource;
import io.github.haengguk.wavespace.repositories.ArtistAliasRepository;
import io.github.haengguk.wavespace.repositories.ArtistRepository;
import org.springframework.data.domain.PageRequest;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.List;

// 곡에만 있는 아티스트를 artists에 등록하고 iTunes 이름 별칭을 바로 붙임.
// 위키미디어 사진 수집이 꺼져 있거나 밀려 있어도 공연 매칭과 아티스트 공연 조회가 되도록 사진 수집과 분리
@Service
public class ArtistRegistrar {

    private final ArtistRepository artistRepository;
    private final ArtistAliasRepository artistAliasRepository;

    public ArtistRegistrar(ArtistRepository artistRepository, ArtistAliasRepository artistAliasRepository) {
        this.artistRepository = artistRepository;
        this.artistAliasRepository = artistAliasRepository;
    }

    // PENDING으로 등록하고 iTunes 이름 별칭 추가. 반환값은 등록한 수
    @Transactional
    public int registerNewArtists(int limit) {
        List<ArtistSeed> seeds = artistRepository.findUnregistered(PageRequest.of(0, limit));
        List<Artist> artists = artistRepository.saveAll(
                seeds.stream().map(seed -> new Artist(seed.itunesArtistId(), seed.name())).toList());
        artists.forEach(this::addNameAlias);
        return seeds.size();
    }

    // iTunes에서 확인한 아티스트 한 명 등록. 반환값은 새로 등록했는지 여부
    @Transactional
    public boolean registerArtist(Long itunesArtistId, String name) {
        if (artistRepository.findByItunesArtistId(itunesArtistId).isPresent()) {
            return false;
        }
        addNameAlias(artistRepository.saveAndFlush(new Artist(itunesArtistId, name)));
        return true;
    }

    // 별칭 기능 이전에 등록됐거나 사진 수집을 아직 거치지 않은 아티스트의 iTunes 이름 별칭 채우기.
    // 같은 정규화 값의 수동 별칭이 있으면 그쪽을 유지. 반환값은 추가한 수
    @Transactional
    public int addMissingNameAliases() {
        int added = 0;
        for (Artist artist : artistRepository.findWithoutItunesAlias()) {
            if (addNameAlias(artist)) {
                added++;
            }
        }
        return added;
    }

    private boolean addNameAlias(Artist artist) {
        String alias = artist.getName() == null ? "" : artist.getName().trim();
        String normalized = ArtistNames.normalize(alias);
        if (normalized.isEmpty() || alias.length() > ArtistAlias.MAX_LENGTH || normalized.length() > ArtistAlias.MAX_LENGTH
                || artistAliasRepository.existsByArtistIdAndNormalized(artist.getId(), normalized)) {
            return false;
        }
        artistAliasRepository.save(new ArtistAlias(artist, alias, normalized, ArtistAliasSource.ITUNES));
        return true;
    }
}
