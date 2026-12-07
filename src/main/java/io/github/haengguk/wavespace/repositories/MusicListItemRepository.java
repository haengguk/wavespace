package io.github.haengguk.wavespace.repositories;

import io.github.haengguk.wavespace.models.MusicListItem;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.util.Collection;
import java.util.List;

public interface MusicListItemRepository extends JpaRepository<MusicListItem, Long> {

    @Query("""
            select i from MusicListItem i
            left join fetch i.song
            left join fetch i.album
            left join fetch i.artist
            where i.list.id = :listId
            order by i.position asc
            """)
    List<MusicListItem> findByListIdWithTarget(@Param("listId") Long listId);

    // 목록 카드의 앞 4개 커버를 리스트 번호 묶음으로 한 번에 조회
    @Query("""
            select i from MusicListItem i
            left join fetch i.song
            left join fetch i.album
            left join fetch i.artist
            where i.list.id in :listIds and i.position <= :limit
            order by i.list.id asc, i.position asc
            """)
    List<MusicListItem> findPreviewItems(@Param("listIds") Collection<Long> listIds, @Param("limit") int limit);

    @Query("select coalesce(max(i.position), 0) from MusicListItem i where i.list.id = :listId")
    int findMaxPosition(@Param("listId") Long listId);

    boolean existsByListIdAndSongId(Long listId, Long songId);

    boolean existsByListIdAndAlbumId(Long listId, Long albumId);

    boolean existsByListIdAndArtistId(Long listId, Long artistId);

    @Query("select i.list.id from MusicListItem i where i.list.id in :listIds and i.song.id = :songId")
    List<Long> findListIdsContainingSong(@Param("listIds") Collection<Long> listIds, @Param("songId") Long songId);

    @Query("select i.list.id from MusicListItem i where i.list.id in :listIds and i.album.id = :albumId")
    List<Long> findListIdsContainingAlbum(@Param("listIds") Collection<Long> listIds, @Param("albumId") Long albumId);

    @Query("select i.list.id from MusicListItem i where i.list.id in :listIds and i.artist.id = :artistId")
    List<Long> findListIdsContainingArtist(@Param("listIds") Collection<Long> listIds, @Param("artistId") Long artistId);

    long countByListId(Long listId);
}
