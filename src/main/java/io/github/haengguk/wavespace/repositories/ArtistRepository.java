package io.github.haengguk.wavespace.repositories;

import io.github.haengguk.wavespace.dto.ArtistSeed;
import io.github.haengguk.wavespace.models.Artist;
import jakarta.persistence.LockModeType;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.time.LocalDateTime;
import java.util.Collection;
import java.util.List;
import java.util.Optional;

public interface ArtistRepository extends JpaRepository<Artist, Long> {

    Optional<Artist> findByItunesArtistId(Long itunesArtistId);

    List<Artist> findByItunesArtistIdIn(Collection<Long> itunesArtistIds);

    // 관리자 아티스트 검색
    Page<Artist> findByNameContainingIgnoreCase(String name, Pageable pageable);

    // 아티스트 리뷰 작성·수정·삭제를 같은 아티스트 안에서 줄 세우는 잠금
    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("select artist from Artist artist where artist.id = :id")
    Optional<Artist> findByIdForUpdate(@Param("id") Long id);

    // iTunes 아티스트 두 개가 같은 MBID일 수 있어 목록
    List<Artist> findByMusicbrainzId(String musicbrainzId);

    // 비슷한 아티스트 연결. 외부 호출 없이 이미 아는 MBID부터 연결
    List<Artist> findByMusicbrainzIdIn(Collection<String> musicbrainzIds);

    // MusicBrainz 이름 검색 후보 확인용. 이 아티스트의 곡이 실린 앨범과 저장된 앨범의 제목
    @Query(value = """
            SELECT known.title FROM (
                SELECT song.album AS title FROM songs song
                WHERE song.itunes_artist_id = :itunesArtistId AND song.album IS NOT NULL
                UNION
                SELECT album.title FROM albums album WHERE album.itunes_artist_id = :itunesArtistId
            ) known
            LIMIT 200
            """, nativeQuery = true)
    List<String> findKnownAlbumTitles(@Param("itunesArtistId") Long itunesArtistId);

    // 저장된 곡 가운데 artists에 없는 아티스트. 이름은 곡에 적힌 표기 중 가장 앞선 것을 쓴다.
    @Query("""
            select new io.github.haengguk.wavespace.dto.ArtistSeed(song.itunesArtistId, min(song.artist))
            from Song song
            where song.itunesArtistId is not null
              and song.artist is not null
              and song.catalogStatus <> REMOVED
              and not exists (select 1 from Artist known where known.itunesArtistId = song.itunesArtistId)
            group by song.itunesArtistId
            order by song.itunesArtistId
            """)
    List<ArtistSeed> findUnregistered(Pageable pageable);

    // iTunes 출처 별칭이 하나도 없는 아티스트. 공연 매칭 전에 이름 별칭을 채울 대상
    @Query("""
            select artist from Artist artist
            where not exists (
                select 1 from ArtistAlias alias
                where alias.artist = artist and alias.source = ITUNES)
            order by artist.id
            """)
    List<Artist> findWithoutItunesAlias();

    // 처음 보는 아티스트가 먼저, 그다음 FOUND는 foundBefore, NONE은 noneBefore 이전에 확인한 순서대로
    // MBID를 한 번도 확인하지 않은 아티스트, 배경·위키데이터 정보를 아직 읽지 않은 아티스트도 포함. 수동 지정 MBID는 다시 볼 필요 없음
    // Fanart.tv는 MBID가 있는 아티스트만, 위키미디어와 따로 정한 주기로. 끈 출처의 조건은 보지 않음
    @Query("""
            select artist from Artist artist
            where (:wikimedia = true and (
                       artist.imageStatus = PENDING
                    or (artist.imageStatus = FOUND and artist.imageCheckedAt < :foundBefore)
                    or (artist.imageStatus = NONE and artist.imageCheckedAt < :noneBefore)
                    or artist.bannerStatus = PENDING
                    or artist.infoStatus = PENDING
                    or (artist.mbidCheckedAt is null and (artist.mbidSource is null or artist.mbidSource <> MANUAL))))
               or (:fanart = true and artist.musicbrainzId is not null and (
                       artist.fanartStatus = PENDING
                    or (artist.fanartStatus = FOUND and artist.fanartCheckedAt < :fanartFoundBefore)
                    or (artist.fanartStatus = NONE and artist.fanartCheckedAt < :fanartNoneBefore)))
            order by artist.imageCheckedAt asc nulls first, artist.fanartCheckedAt asc nulls first, artist.id asc
            """)
    List<Artist> findDueForImageCheck(@Param("wikimedia") boolean wikimedia,
            @Param("foundBefore") LocalDateTime foundBefore, @Param("noneBefore") LocalDateTime noneBefore,
            @Param("fanart") boolean fanart, @Param("fanartFoundBefore") LocalDateTime fanartFoundBefore,
            @Param("fanartNoneBefore") LocalDateTime fanartNoneBefore, Pageable pageable);

    // 신보 확인 차례가 된 아티스트. 최근 리뷰(곡·앨범·아티스트)가 있거나 지금 차트에 든 아티스트만.
    // 확인한 지 오래된 순 → 최근 리뷰 많은 순. chartArtistIds는 비어 있으면 안 됨(IN 절)
    @Query(value = """
            select artist.id
            from artists artist
            left join (
                select target.artist_id, count(*) as review_count
                from (
                    select review.artist_id
                    from reviews review
                    where review.artist_id is not null
                      and review.deleted_at is null
                      and review.created_at >= :reviewedSince
                    union all
                    select song_artist.id
                    from reviews review
                    join songs song on song.id = review.song_id
                    join artists song_artist on song_artist.itunes_artist_id = song.itunes_artist_id
                    where review.deleted_at is null
                      and review.created_at >= :reviewedSince
                    union all
                    select album_artist.id
                    from reviews review
                    join albums album on album.id = review.album_id
                    join artists album_artist on album_artist.itunes_artist_id = album.itunes_artist_id
                    where review.deleted_at is null
                      and review.created_at >= :reviewedSince
                ) target
                group by target.artist_id
            ) recent on recent.artist_id = artist.id
            where (artist.releases_checked_at is null or artist.releases_checked_at < :checkedBefore)
              and (recent.review_count is not null
                   or artist.itunes_artist_id in (:chartArtistIds)
                   or exists (
                       select 1 from chart_entries entry
                       join songs song on song.id = entry.song_id
                       where song.itunes_artist_id = artist.itunes_artist_id)
                   or exists (
                       select 1 from chart_entries entry
                       join albums album on album.itunes_collection_id = entry.itunes_collection_id
                       where album.itunes_artist_id = artist.itunes_artist_id))
            order by artist.releases_checked_at asc nulls first, coalesce(recent.review_count, 0) desc, artist.id asc
            limit :limit
            """, nativeQuery = true)
    List<Long> findReleaseCheckTargetIds(@Param("checkedBefore") LocalDateTime checkedBefore,
            @Param("reviewedSince") LocalDateTime reviewedSince,
            @Param("chartArtistIds") Collection<Long> chartArtistIds,
            @Param("limit") int limit);

    @Modifying
    @Query("update Artist artist set artist.releasesCheckedAt = :checkedAt where artist.id in :ids")
    int markReleasesChecked(@Param("ids") Collection<Long> ids, @Param("checkedAt") LocalDateTime checkedAt);
}
