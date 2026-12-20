package io.github.haengguk.wavespace.repositories;

// 비슷한 아티스트 연결의 가까운 순서. 카드 후보, 담은 시드 조건, 대표곡 수집 대상, 아티스트 화면이 같은 순서를 씀.
// 원본 점수는 함께 들은 횟수라 누구와도 함께 듣는 인기 아티스트가 위로 오므로, 상대도 시드를 비슷하다고 꼽는지를 먼저 봄.
// artist_similars의 별칭이 link이고 similar_artist_id가 있는 조회에 붙여 씀
final class SimilarLinkOrder {

    static final String JOINS = """
            JOIN artists link_seed ON link_seed.id = link.artist_id
            JOIN artists link_target ON link_target.id = link.similar_artist_id
            LEFT JOIN LATERAL (
                SELECT MIN(back.position) AS position
                FROM artist_similars back
                WHERE back.artist_id = link.similar_artist_id
                  AND (back.similar_artist_id = link.artist_id OR back.similar_mbid = link_seed.musicbrainz_id)
            ) back ON TRUE
            """;

    // 상대의 목록을 모았는데 시드가 없는 연결. 아직 모으지 않았거나 모을 자료가 없으면 알 수 없어 한쪽으로 보지 않음
    static final String ONE_SIDED = "(back.position IS NULL AND link_target.similar_status = 'FOUND')";

    // 서로 꼽는 사이(두 순위의 합이 작은 순) → 알 수 없는 사이 → 한쪽만 꼽는 사이. 뒤의 둘은 원본 순위대로
    static final String ORDER_BY = "CASE WHEN back.position IS NOT NULL THEN 0 WHEN " + ONE_SIDED
            + " THEN 2 ELSE 1 END, link.position + COALESCE(back.position, 0), link.position";

    private SimilarLinkOrder() {
    }
}
