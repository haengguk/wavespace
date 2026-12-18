package io.github.haengguk.wavespace.repositories;

import io.github.haengguk.wavespace.models.MusicList;
import jakarta.persistence.LockModeType;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.util.Collection;
import java.util.List;
import java.util.Optional;

// 삭제된 리스트는 조회 메서드마다 deletedAt 조건으로 제외. 빈 리스트와 비공개 리스트는 공개 목록 쿼리에서 itemCount·isPrivate 조건으로 제외
public interface MusicListRepository extends JpaRepository<MusicList, Long> {

    // 신고 관리 미리보기. 삭제된 리스트도 포함하고 작성자를 함께 읽어 N+1 방지
    @Query("select l from MusicList l join fetch l.user where l.id in :ids")
    List<MusicList> findForReportPreview(@Param("ids") Collection<Long> ids);

    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("select l from MusicList l where l.id = :id and l.deletedAt is null")
    Optional<MusicList> findByIdForUpdate(@Param("id") Long id);

    Optional<MusicList> findByIdAndDeletedAtIsNull(Long id);

    // 외부 조회 전 권한 확인용. 트랜잭션 밖에서 프록시를 건드리지 않도록 작성자 번호만 조회
    @Query("select l.user.id from MusicList l where l.id = :id and l.deletedAt is null")
    Optional<Long> findOwnerIdById(@Param("id") Long id);

    @Query("select l from MusicList l join fetch l.user where l.id = :id and l.deletedAt is null")
    Optional<MusicList> findDetailById(@Param("id") Long id);

    @Query(value = """
            select l from MusicList l join fetch l.user
            where l.deletedAt is null and l.itemCount > 0 and l.isPrivate = false
            """,
            countQuery = """
                    select count(l) from MusicList l
                    where l.deletedAt is null and l.itemCount > 0 and l.isPrivate = false
                    """)
    Page<MusicList> findPublic(Pageable pageable);

    // 제목 검색. 앞부분이 맞는 리스트를 먼저, 같은 묶음 안에서는 좋아요 많은 순. 인자는 소문자로 바꾸고 %·_를 이스케이프한 값
    @Query("""
            select l from MusicList l join fetch l.user
            where l.deletedAt is null and l.itemCount > 0 and l.isPrivate = false
            and lower(l.title) like :contains escape '\\'
            order by case when lower(l.title) like :prefix escape '\\' then 0 else 1 end, l.likeCount desc, l.id desc
            """)
    List<MusicList> searchPublicByTitle(@Param("contains") String contains, @Param("prefix") String prefix,
            Pageable pageable);

    // 본인이 보면 빈 리스트와 비공개 리스트도 포함. 비로그인은 어떤 사용자와도 일치하지 않는 번호를 넘김.
    // 고정한 리스트를 최근에 고정한 것부터 앞에 두고 나머지는 최근 수정순
    @Query(value = """
            select l from MusicList l join fetch l.user
            where l.user.id = :userId and l.deletedAt is null
            and ((l.itemCount > 0 and l.isPrivate = false) or l.user.id = :viewerId)
            order by l.pinnedAt desc nulls last, l.updatedAt desc, l.id desc
            """,
            countQuery = """
                    select count(l) from MusicList l
                    where l.user.id = :userId and l.deletedAt is null
                    and ((l.itemCount > 0 and l.isPrivate = false) or l.user.id = :viewerId)
                    """)
    Page<MusicList> findByOwner(@Param("userId") Long userId, @Param("viewerId") Long viewerId, Pageable pageable);

    // 링크 미리보기와 공개 프로필용. 빈 리스트와 비공개 리스트는 세지 않음
    @Query("""
            select count(l) from MusicList l
            where l.user.id = :userId and l.deletedAt is null and l.itemCount > 0 and l.isPrivate = false
            """)
    long countPublicByOwner(@Param("userId") Long userId);

    // 본인에게 보이는 리스트 수. 빈 리스트와 비공개 리스트도 포함
    long countByUserIdAndDeletedAtIsNull(Long userId);

    @Query("select l from MusicList l where l.user.id = :userId and l.deletedAt is null order by l.updatedAt desc, l.id desc")
    List<MusicList> findAllByOwner(@Param("userId") Long userId);

    @Query("select count(l) from MusicList l where l.user.id = :userId and l.deletedAt is null and l.pinnedAt is not null")
    long countPinnedByOwner(@Param("userId") Long userId);

    @Query("""
            select l from MusicList l join fetch l.user
            where l.deletedAt is null and l.itemCount > 0 and l.isPrivate = false
            and exists (select 1 from MusicListItem i where i.list = l and i.song.id = :songId)
            order by l.likeCount desc, l.id desc
            """)
    List<MusicList> findPublicBySong(@Param("songId") Long songId, Pageable pageable);

    @Query("""
            select l from MusicList l join fetch l.user
            where l.deletedAt is null and l.itemCount > 0 and l.isPrivate = false
            and exists (select 1 from MusicListItem i where i.list = l and i.album.itunesCollectionId = :collectionId)
            order by l.likeCount desc, l.id desc
            """)
    List<MusicList> findPublicByAlbum(@Param("collectionId") Long collectionId, Pageable pageable);

    // 아티스트 자체나 그 아티스트의 곡·앨범 가운데 하나라도 담은 리스트를 한 번씩. 같은 이름과 섞이지 않게 iTunes 아티스트 ID로 비교.
    // 항목은 곡·앨범·아티스트 중 하나만 채워지므로, 안쪽 조인으로 묶이면 모두 빠지는 or 조건 대신 종류별로 확인
    @Query("""
            select l from MusicList l join fetch l.user
            where l.deletedAt is null and l.itemCount > 0 and l.isPrivate = false
            and (exists (select 1 from MusicListItem i where i.list = l and i.artist.itunesArtistId = :itunesArtistId)
                or exists (select 1 from MusicListItem i where i.list = l and i.song.itunesArtistId = :itunesArtistId)
                or exists (select 1 from MusicListItem i where i.list = l and i.album.itunesArtistId = :itunesArtistId))
            order by l.likeCount desc, l.id desc
            """)
    List<MusicList> findPublicByArtist(@Param("itunesArtistId") Long itunesArtistId, Pageable pageable);

    // 알림 요약용 일괄 조회. 빈 리스트도 포함하고 삭제된 리스트만 제외
    List<MusicList> findByIdInAndDeletedAtIsNull(Collection<Long> ids);

    // 피드에 쓰는 일괄 조회. 삭제됐거나 빈 리스트, 비공개 리스트는 제외
    @Query("""
            select l from MusicList l
            where l.id in :ids and l.deletedAt is null and l.itemCount > 0 and l.isPrivate = false
            """)
    List<MusicList> findVisibleByIdIn(@Param("ids") Collection<Long> ids);
}
