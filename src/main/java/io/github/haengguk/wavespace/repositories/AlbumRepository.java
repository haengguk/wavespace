package io.github.haengguk.wavespace.repositories;

import io.github.haengguk.wavespace.models.Album;
import jakarta.persistence.LockModeType;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.time.LocalDateTime;
import java.util.Collection;
import java.util.List;
import java.util.Optional;

public interface AlbumRepository extends JpaRepository<Album, Long> {

    Optional<Album> findByItunesCollectionId(Long itunesCollectionId);

    List<Album> findByItunesCollectionIdIn(Collection<Long> itunesCollectionIds);

    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("select album from Album album where album.id = :id")
    Optional<Album> findByIdForUpdate(@Param("id") Long id);

    // 배치가 앨범 행을 갱신할 때 리뷰 통계 쓰기와 엇갈려 덮어쓰지 않도록 id 순서로 잠금
    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("select album from Album album where album.itunesCollectionId in :collectionIds order by album.id")
    List<Album> findByItunesCollectionIdInForUpdate(@Param("collectionIds") Collection<Long> collectionIds);

    // 발매일 채우기 대상. 찾지 못한 앨범은 확인 시각이 checkedBefore보다 오래돼야 다시 조회
    @Query("""
            select album from Album album
            where album.releaseDate is null and album.catalogStatus = ACTIVE
              and (album.metadataCheckedAt is null or album.metadataCheckedAt < :checkedBefore)
            order by album.metadataCheckedAt asc nulls first, album.id asc
            """)
    List<Album> findReleaseBackfillCandidates(@Param("checkedBefore") LocalDateTime checkedBefore, Pageable pageable);
}
