package io.github.haengguk.wavespace.services.catalog;

import io.github.haengguk.wavespace.models.Album;
import io.github.haengguk.wavespace.repositories.AlbumRepository;
import io.github.haengguk.wavespace.repositories.ArtistRepository;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.LocalDateTime;
import java.util.Collection;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.stream.Collectors;

// 신보 수집 결과는 짧은 트랜잭션으로 반영. 그 사이 들어온 리뷰 통계를 덮어쓰지 않도록 기존 앨범 행은 잠그거나 건드리지 않음
@Service
public class AlbumReleaseWriter {

    private final AlbumRepository albumRepository;
    private final ArtistRepository artistRepository;

    public AlbumReleaseWriter(AlbumRepository albumRepository, ArtistRepository artistRepository) {
        this.albumRepository = albumRepository;
        this.artistRepository = artistRepository;
    }

    // fresh에 없는 앨범은 확인 시각만 남겨 재조회 간격 뒤로 미룸. 반환값은 발매일이 새로 채워진 앨범 수
    @Transactional
    public int apply(List<Long> checkedCollectionIds, Map<Long, Album> fresh, LocalDateTime checkedAt) {
        int filled = 0;
        for (Album album : albumRepository.findByItunesCollectionIdInForUpdate(checkedCollectionIds)) {
            Album latest = fresh.get(album.getItunesCollectionId());
            if (latest == null) {
                album.setMetadataCheckedAt(checkedAt);
                continue;
            }
            boolean wasEmpty = album.getReleaseDate() == null;
            album.fillRelease(latest, checkedAt);
            if (wasEmpty && album.getReleaseDate() != null) {
                filled++;
            }
        }
        return filled;
    }

    // 없는 앨범만 저장. 이미 있는 행의 빈 발매일은 채우기 단계 몫. 반환값은 새로 저장한 수
    @Transactional
    public int insertNew(Collection<Album> albums) {
        if (albums.isEmpty()) {
            return 0;
        }
        Set<Long> existing = albumRepository.findByItunesCollectionIdIn(
                        albums.stream().map(Album::getItunesCollectionId).toList()).stream()
                .map(Album::getItunesCollectionId)
                .collect(Collectors.toSet());
        List<Album> created = albums.stream()
                .filter(album -> !existing.contains(album.getItunesCollectionId()))
                .toList();
        albumRepository.saveAll(created);
        return created.size();
    }

    // 아티스트 확인 시각은 앨범 저장과 같은 트랜잭션. 저장이 실패하면 다음 실행에서 다시 확인
    @Transactional
    public int insertNewAndMarkChecked(Collection<Album> albums, Collection<Long> artistIds, LocalDateTime checkedAt) {
        int inserted = insertNew(albums);
        artistRepository.markReleasesChecked(artistIds, checkedAt);
        return inserted;
    }
}
