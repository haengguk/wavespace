package io.github.haengguk.wavespace.repositories;

import io.github.haengguk.wavespace.dto.AdminArtistCoverageResponseDto.Coverage;
import io.github.haengguk.wavespace.dto.AdminArtistCoverageResponseDto.Meta;
import io.github.haengguk.wavespace.dto.AdminArtistCoverageResponseDto.ShownPhoto;
import org.springframework.jdbc.core.namedparam.MapSqlParameterSource;
import org.springframework.jdbc.core.namedparam.NamedParameterJdbcTemplate;
import org.springframework.stereotype.Repository;

import java.sql.ResultSet;
import java.sql.SQLException;
import java.util.List;

// 관리자 아티스트 탭의 메타 보유율. 아티스트 표를 한 번만 훑음
@Repository
public class AdminArtistCoverageRepository {

    // MBID는 상태 열이 없어 값과 확인 시각으로 나눔. 사진 파일이 비어 있는 FOUND는 화면에 못 쓰므로 없음으로 셈
    private static final String COUNTS = """
            SELECT COUNT(*) AS artists,
                   COUNT(*) FILTER (WHERE image_status = 'FOUND' AND image_file IS NOT NULL) AS photo_found,
                   COUNT(*) FILTER (WHERE image_status = 'PENDING') AS photo_pending,
                   COUNT(*) FILTER (WHERE banner_status = 'FOUND' AND banner_file IS NOT NULL) AS banner_found,
                   COUNT(*) FILTER (WHERE banner_status = 'PENDING') AS banner_pending,
                   COUNT(*) FILTER (WHERE musicbrainz_id IS NOT NULL) AS mbid_found,
                   COUNT(*) FILTER (WHERE musicbrainz_id IS NULL AND mbid_checked_at IS NULL) AS mbid_pending,
                   COUNT(*) FILTER (WHERE fanart_status = 'FOUND') AS fanart_found,
                   COUNT(*) FILTER (WHERE fanart_status = 'PENDING') AS fanart_pending,
                   COUNT(*) FILTER (WHERE similar_status = 'FOUND') AS similar_found,
                   COUNT(*) FILTER (WHERE similar_status = 'PENDING') AS similar_pending,
                   COUNT(*) FILTER (WHERE info_status = 'FOUND') AS info_found,
                   COUNT(*) FILTER (WHERE info_status = 'PENDING') AS info_pending,
                   COUNT(*) FILTER (WHERE image_status = 'PENDING' OR banner_status = 'PENDING'
                                    OR (musicbrainz_id IS NULL AND mbid_checked_at IS NULL)
                                    OR (:fanart AND fanart_status = 'PENDING')
                                    OR similar_status = 'PENDING' OR info_status = 'PENDING') AS waiting,
                   COUNT(*) FILTER (WHERE image_status = 'FOUND' AND image_file IS NOT NULL
                                    AND image_source = 'MANUAL') AS shown_manual,
                   COUNT(*) FILTER (WHERE NOT (image_status = 'FOUND' AND image_file IS NOT NULL
                                               AND image_source = 'MANUAL')
                                    AND :fanart AND fanart_status = 'FOUND' AND fanart_thumb_url IS NOT NULL)
                       AS shown_fanart,
                   COUNT(*) FILTER (WHERE image_status = 'FOUND' AND image_file IS NOT NULL
                                    AND image_source IS DISTINCT FROM 'MANUAL'
                                    AND NOT (:fanart AND fanart_status = 'FOUND' AND fanart_thumb_url IS NOT NULL))
                       AS shown_wikimedia
            FROM artists
            """;

    public record Counts(long artists, long waiting, List<Coverage> coverage, ShownPhoto shownPhoto) {
    }

    private final NamedParameterJdbcTemplate jdbc;

    public AdminArtistCoverageRepository(NamedParameterJdbcTemplate jdbc) {
        this.jdbc = jdbc;
    }

    // fanartEnabled가 false면 Fanart 확인 전은 대기에서 빼고, 보이는 사진도 Fanart를 건너뜀
    public Counts counts(boolean fanartEnabled) {
        return jdbc.queryForObject(COUNTS, new MapSqlParameterSource("fanart", fanartEnabled),
                (rs, rowNum) -> toCounts(rs));
    }

    private static Counts toCounts(ResultSet rs) throws SQLException {
        long artists = rs.getLong("artists");
        List<Coverage> coverage = List.of(
                coverage(Meta.PHOTO, artists, rs.getLong("photo_found"), rs.getLong("photo_pending")),
                coverage(Meta.BANNER, artists, rs.getLong("banner_found"), rs.getLong("banner_pending")),
                coverage(Meta.MBID, artists, rs.getLong("mbid_found"), rs.getLong("mbid_pending")),
                coverage(Meta.FANART, artists, rs.getLong("fanart_found"), rs.getLong("fanart_pending")),
                coverage(Meta.SIMILAR, artists, rs.getLong("similar_found"), rs.getLong("similar_pending")),
                coverage(Meta.INFO, artists, rs.getLong("info_found"), rs.getLong("info_pending")));
        long manual = rs.getLong("shown_manual");
        long fanart = rs.getLong("shown_fanart");
        long wikimedia = rs.getLong("shown_wikimedia");
        return new Counts(artists, rs.getLong("waiting"), coverage,
                new ShownPhoto(manual, fanart, wikimedia, artists - manual - fanart - wikimedia));
    }

    // 확인했지만 쓸 값이 없는 수. FOUND인데 파일이 빈 행도 여기 들어감
    private static Coverage coverage(Meta meta, long artists, long found, long pending) {
        return new Coverage(meta, found, artists - found - pending, pending);
    }
}
