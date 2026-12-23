package io.github.haengguk.wavespace.repositories;

import io.github.haengguk.wavespace.dto.ArtistSeed;
import io.github.haengguk.wavespace.models.Song;
import io.github.haengguk.wavespace.services.catalog.ArtistLabelParser.ParsedLabel;
import org.springframework.jdbc.core.namedparam.MapSqlParameterSource;
import org.springframework.jdbc.core.namedparam.NamedParameterJdbcTemplate;
import org.springframework.jdbc.core.namedparam.SqlParameterSource;
import org.springframework.stereotype.Repository;

import java.sql.Timestamp;
import java.time.LocalDateTime;
import java.util.Collection;
import java.util.List;

// 디깅 대표곡·장르 인기곡 수집 대상 조회와 저장. 여러 테이블을 합치는 집계라 네이티브 SQL
@Repository
public class DigPoolRepository {

    // songs의 VARCHAR 길이. 긴 값 하나로 아티스트 전체 저장이 롤백되지 않도록 글자는 자르고 주소는 비움
    private static final int TEXT_LIMIT = 255;
    private static final int URL_LIMIT = 512;

    public record UncollectedArtist(long id, long itunesArtistId) {
    }

    public record SongGenre(long itunesArtistId, String genre) {
    }

    private final NamedParameterJdbcTemplate jdbc;

    public DigPoolRepository(NamedParameterJdbcTemplate jdbc) {
        this.jdbc = jdbc;
    }

    // since 이후 누군가 높게 평가했거나 대표 픽·나중에 듣기·디깅 담기로 고른 대상의 아티스트. 가장 최근 흔적 순
    public List<ArtistSeed> findSeeds(LocalDateTime since, int minRatingHalf, int limit) {
        MapSqlParameterSource params = new MapSqlParameterSource()
                .addValue("since", Timestamp.valueOf(since))
                .addValue("minRatingHalf", minRatingHalf)
                .addValue("limit", limit);
        return jdbc.query("""
                SELECT seed.itunes_artist_id, MIN(seed.name) AS name, MAX(seed.marked_at) AS last_marked_at
                FROM (
                    SELECT song.itunes_artist_id, song.artist AS name, review.created_at AS marked_at
                    FROM reviews review JOIN songs song ON song.id = review.song_id
                    WHERE review.deleted_at IS NULL AND review.rating_half >= :minRatingHalf
                      AND review.created_at >= :since
                    UNION ALL
                    SELECT album.itunes_artist_id, album.artist, review.created_at
                    FROM reviews review JOIN albums album ON album.id = review.album_id
                    WHERE review.deleted_at IS NULL AND review.rating_half >= :minRatingHalf
                      AND review.created_at >= :since
                    UNION ALL
                    SELECT artist.itunes_artist_id, artist.name, review.created_at
                    FROM reviews review JOIN artists artist ON artist.id = review.artist_id
                    WHERE review.deleted_at IS NULL AND review.rating_half >= :minRatingHalf
                      AND review.created_at >= :since
                    UNION ALL
                    SELECT song.itunes_artist_id, song.artist, pick.created_at
                    FROM profile_picks pick JOIN songs song ON song.id = pick.song_id
                    WHERE pick.created_at >= :since
                    UNION ALL
                    SELECT album.itunes_artist_id, album.artist, pick.created_at
                    FROM profile_picks pick JOIN albums album ON album.id = pick.album_id
                    WHERE pick.created_at >= :since
                    UNION ALL
                    SELECT song.itunes_artist_id, song.artist, saved.created_at
                    FROM listen_later saved JOIN songs song ON song.id = saved.song_id
                    WHERE saved.created_at >= :since
                    UNION ALL
                    SELECT album.itunes_artist_id, album.artist, saved.created_at
                    FROM listen_later saved JOIN albums album ON album.id = saved.album_id
                    WHERE saved.created_at >= :since
                    UNION ALL
                    SELECT artist.itunes_artist_id, artist.name, saved.created_at
                    FROM listen_later saved JOIN artists artist ON artist.id = saved.artist_id
                    WHERE saved.created_at >= :since
                    UNION ALL
                    SELECT song.itunes_artist_id, song.artist, judged.updated_at
                    FROM dig_feedback judged JOIN songs song ON song.id = judged.song_id
                    WHERE judged.action = 'SAVE' AND judged.updated_at >= :since
                ) seed
                WHERE seed.itunes_artist_id IS NOT NULL AND seed.name IS NOT NULL
                GROUP BY seed.itunes_artist_id
                ORDER BY last_marked_at DESC, seed.itunes_artist_id
                LIMIT :limit
                """, params, (rs, row) -> new ArtistSeed(rs.getLong("itunes_artist_id"), rs.getString("name")));
    }

    // 시드 자신과, 시드마다 가까운 순 linkedPerSeed명까지의 연결된 비슷한 아티스트 가운데 대표곡을 다시 볼 차례인 아티스트.
    // 시드와 앞쪽 firstPerSeed명이 먼저, 그 안에서는 한 번도 보지 않은 아티스트가 먼저
    public List<Long> findDueArtistIds(Collection<Long> seedArtistIds, int firstPerSeed, int linkedPerSeed,
            LocalDateTime foundBefore, LocalDateTime noneBefore, int limit) {
        if (seedArtistIds.isEmpty() || limit <= 0) {
            return List.of();
        }
        MapSqlParameterSource params = new MapSqlParameterSource()
                .addValue("seedIds", seedArtistIds)
                .addValue("firstPerSeed", firstPerSeed)
                .addValue("linkedPerSeed", linkedPerSeed)
                .addValue("foundBefore", Timestamp.valueOf(foundBefore))
                .addValue("noneBefore", Timestamp.valueOf(noneBefore))
                .addValue("limit", limit);
        return jdbc.queryForList("""
                WITH ranked AS (
                    SELECT link.similar_artist_id AS artist_id,
                           ROW_NUMBER() OVER (PARTITION BY link.artist_id ORDER BY\s""" + SimilarLinkOrder.ORDER_BY + """
                           ) AS rank
                    FROM artist_similars link
                    """ + SimilarLinkOrder.JOINS + """
                    WHERE link.artist_id IN (:seedIds) AND link.similar_artist_id IS NOT NULL
                ), linked AS (
                    SELECT ranked.artist_id, MIN(ranked.rank) AS rank
                    FROM ranked WHERE ranked.rank <= :linkedPerSeed
                    GROUP BY ranked.artist_id
                )
                SELECT artist.id
                FROM artists artist
                LEFT JOIN linked ON linked.artist_id = artist.id
                WHERE (artist.id IN (:seedIds) OR linked.artist_id IS NOT NULL)
                  AND (artist.dig_status = 'PENDING'
                       OR (artist.dig_status = 'FOUND' AND artist.dig_checked_at < :foundBefore)
                       OR (artist.dig_status = 'NONE' AND artist.dig_checked_at < :noneBefore))
                ORDER BY CASE WHEN artist.id IN (:seedIds) OR linked.rank <= :firstPerSeed THEN 0 ELSE 1 END,
                         artist.dig_checked_at ASC NULLS FIRST, artist.id
                LIMIT :limit
                """, params, Long.class);
    }

    // 이름만 저장해 둔 비슷한 아티스트 가운데 그 뒤에 등록돼 MBID로 알아볼 수 있게 된 아티스트 연결. 외부 호출 없음.
    // 자기 자신과는 잇지 않음. 반환값은 채운 연결 수
    public int fillSimilarLinks() {
        return jdbc.update("""
                UPDATE artist_similars link
                SET similar_artist_id = known.id
                FROM (SELECT artist.musicbrainz_id, MIN(artist.id) AS id FROM artists artist
                      WHERE artist.musicbrainz_id IS NOT NULL
                      GROUP BY artist.musicbrainz_id) known
                WHERE link.similar_artist_id IS NULL AND link.similar_mbid = known.musicbrainz_id
                  AND link.artist_id <> known.id
                """, new MapSqlParameterSource());
    }

    // MBID는 알지만 비슷한 아티스트를 모은 적 없는 아티스트. 등록한 순이고 조회에 실패해 미룬 아티스트는 뒤로
    public List<Long> findArtistIdsWithoutSimilars(int limit) {
        if (limit <= 0) {
            return List.of();
        }
        return jdbc.queryForList("""
                SELECT artist.id FROM artists artist
                WHERE artist.musicbrainz_id IS NOT NULL AND artist.similar_status = 'PENDING'
                ORDER BY artist.similar_checked_at ASC NULLS FIRST, artist.id
                LIMIT :limit
                """, new MapSqlParameterSource("limit", limit), Long.class);
    }

    public long countCollectedArtists() {
        return jdbc.queryForObject("SELECT COUNT(*) FROM artists WHERE dig_status = 'FOUND'",
                new MapSqlParameterSource(), Long.class);
    }

    // 등록됐지만 대표곡을 모은 적 없는 아티스트. 응답에서 빠졌거나 조회에 실패해 미룬 아티스트는 뒤로
    // 아직 조회한 적 없는 아티스트 중에서는 먼저 모을 하위 장르가 앞
    public List<UncollectedArtist> findUncollectedArtists(int prioritySubgenreId) {
        return jdbc.query("""
                SELECT artist.id, artist.itunes_artist_id FROM artists artist
                WHERE artist.dig_status = 'PENDING'
                ORDER BY artist.dig_checked_at ASC NULLS FIRST,
                         EXISTS (SELECT 1 FROM artist_subgenres subgenre
                                 WHERE subgenre.itunes_artist_id = artist.itunes_artist_id
                                   AND subgenre.subgenre_id = :prioritySubgenreId) DESC,
                         artist.id
                """, new MapSqlParameterSource("prioritySubgenreId", prioritySubgenreId),
                (rs, row) -> new UncollectedArtist(rs.getLong("id"), rs.getLong("itunes_artist_id")));
    }

    // 이 아티스트들 가운데 등록됐지만 대표곡을 조회한 적 없는 아티스트
    public List<UncollectedArtist> findUntriedArtists(Collection<Long> itunesArtistIds) {
        if (itunesArtistIds.isEmpty()) {
            return List.of();
        }
        return jdbc.query("""
                SELECT artist.id, artist.itunes_artist_id FROM artists artist
                WHERE artist.itunes_artist_id IN (:itunesArtistIds)
                  AND artist.dig_status = 'PENDING' AND artist.dig_checked_at IS NULL
                """, new MapSqlParameterSource("itunesArtistIds", itunesArtistIds),
                (rs, row) -> new UncollectedArtist(rs.getLong("id"), rs.getLong("itunes_artist_id")));
    }

    // 곡에서 읽은 하위 장르가 하나도 없는 아티스트의 대표곡 장르 이름
    public List<SongGenre> findSongGenresWithoutSubgenre() {
        return jdbc.query("""
                SELECT DISTINCT artist.itunes_artist_id, song.genre
                FROM artist_dig_tracks track
                JOIN artists artist ON artist.id = track.artist_id
                JOIN songs song ON song.id = track.song_id
                WHERE song.genre IS NOT NULL
                  AND NOT EXISTS (SELECT 1 FROM artist_subgenres known
                                  WHERE known.itunes_artist_id = artist.itunes_artist_id AND known.origin = 'SONG')
                """, (rs, row) -> new SongGenre(rs.getLong("itunes_artist_id"), rs.getString("genre")));
    }

    // 장르 단위로 통째 교체. songIds 순서가 순위. 호출자 트랜잭션 안에서 실행
    public void replaceGenreTopTracks(String genre, List<Long> songIds, LocalDateTime fetchedAt) {
        jdbc.update("DELETE FROM genre_top_tracks WHERE genre = :genre", new MapSqlParameterSource("genre", genre));
        Timestamp fetched = Timestamp.valueOf(fetchedAt);
        SqlParameterSource[] rows = new SqlParameterSource[songIds.size()];
        for (int i = 0; i < songIds.size(); i++) {
            rows[i] = new MapSqlParameterSource()
                    .addValue("genre", genre)
                    .addValue("position", i + 1)
                    .addValue("songId", songIds.get(i))
                    .addValue("fetchedAt", fetched);
        }
        jdbc.batchUpdate("""
                INSERT INTO genre_top_tracks (genre, position, song_id, fetched_at)
                VALUES (:genre, :position, :songId, :fetchedAt)
                """, rows);
    }

    // 대표곡을 모은 아티스트 가운데 레이블·유통사를 아직 읽지 않은 아티스트. 새 아티스트가 상한보다 많이
    // 들어와도 계속 밀리는 아티스트가 없도록 대표곡을 먼저 확인한 순
    public List<Long> findArtistIdsWithoutLabels(int limit) {
        if (limit <= 0) {
            return List.of();
        }
        return jdbc.queryForList("""
                SELECT artist.id FROM artists artist
                WHERE artist.labels_checked_at IS NULL AND artist.dig_status = 'FOUND'
                ORDER BY artist.dig_checked_at NULLS FIRST, artist.id
                LIMIT :limit
                """, new MapSqlParameterSource("limit", limit), Long.class);
    }

    // 아티스트 단위로 통째 교체하고 확인 시각을 남김. 호출자 트랜잭션 안에서 실행
    public void replaceLabels(Long artistId, List<ParsedLabel> labels, LocalDateTime checkedAt) {
        MapSqlParameterSource artist = new MapSqlParameterSource()
                .addValue("artistId", artistId)
                .addValue("checkedAt", Timestamp.valueOf(checkedAt));
        jdbc.update("DELETE FROM artist_labels WHERE artist_id = :artistId", artist);
        if (!labels.isEmpty()) {
            SqlParameterSource[] rows = labels.stream()
                    .map(label -> new MapSqlParameterSource()
                            .addValue("artistId", artistId)
                            .addValue("kind", label.kind().name())
                            .addValue("name", label.name())
                            .addValue("normalized", label.normalized()))
                    .toArray(SqlParameterSource[]::new);
            jdbc.batchUpdate("""
                    INSERT INTO artist_labels (artist_id, kind, name, normalized)
                    VALUES (:artistId, :kind, :name, :normalized)
                    ON CONFLICT (artist_id, kind, normalized) DO NOTHING
                    """, rows);
        }
        jdbc.update("UPDATE artists SET labels_checked_at = :checkedAt WHERE id = :artistId", artist);
    }

    // 사용자가 그 사이 먼저 만든 곡은 리뷰·좋아요·메타데이터를 덮어쓰지 않고 그대로 둠
    public void insertSongsIfAbsent(Collection<Song> songs) {
        if (songs.isEmpty()) {
            return;
        }
        SqlParameterSource[] rows = songs.stream().map(DigPoolRepository::row).toArray(SqlParameterSource[]::new);
        jdbc.batchUpdate("""
                INSERT INTO songs (itunes_track_id, artist, title, album, image_url, genre, release_year, duration_ms,
                                   itunes_artist_id, itunes_collection_id, store_url, store_country, catalog_status,
                                   metadata_checked_at, like_count, average_rating, review_count)
                VALUES (:itunesTrackId, :artist, :title, :album, :imageUrl, :genre, :releaseYear, :durationMs,
                        :itunesArtistId, :itunesCollectionId, :storeUrl, :storeCountry, 'ACTIVE',
                        :metadataCheckedAt, 0, 0, 0)
                ON CONFLICT (itunes_track_id) DO NOTHING
                """, rows);
    }

    private static SqlParameterSource row(Song song) {
        return new MapSqlParameterSource()
                .addValue("itunesTrackId", song.getItunesTrackId())
                .addValue("artist", cut(song.getArtist(), TEXT_LIMIT))
                .addValue("title", cut(song.getTitle(), TEXT_LIMIT))
                .addValue("album", cut(song.getAlbum(), TEXT_LIMIT))
                .addValue("imageUrl", fitUrl(song.getImageUrl(), TEXT_LIMIT))
                .addValue("genre", cut(song.getGenre(), TEXT_LIMIT))
                .addValue("releaseYear", song.getReleaseYear())
                .addValue("durationMs", song.getDurationMs())
                .addValue("itunesArtistId", song.getItunesArtistId())
                .addValue("itunesCollectionId", song.getItunesCollectionId())
                .addValue("storeUrl", fitUrl(song.getStoreUrl(), URL_LIMIT))
                .addValue("storeCountry", song.getStoreCountry())
                .addValue("metadataCheckedAt", song.getMetadataCheckedAt() == null
                        ? null : Timestamp.valueOf(song.getMetadataCheckedAt()));
    }

    private static String cut(String value, int limit) {
        return value == null || value.length() <= limit ? value : value.substring(0, limit);
    }

    // 잘린 주소는 깨진 링크라 저장하지 않음
    private static String fitUrl(String value, int limit) {
        return value == null || value.length() <= limit ? value : null;
    }
}
