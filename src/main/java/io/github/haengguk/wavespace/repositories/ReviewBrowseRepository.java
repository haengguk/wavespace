package io.github.haengguk.wavespace.repositories;

import io.github.haengguk.wavespace.models.Review;
import io.github.haengguk.wavespace.models.ReviewOrder;
import io.github.haengguk.wavespace.models.ReviewSubjectType;
import jakarta.persistence.EntityManager;
import jakarta.persistence.Query;
import jakarta.persistence.TypedQuery;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.support.PageableExecutionUtils;
import org.springframework.stereotype.Repository;

import java.time.LocalDateTime;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.Objects;
import java.util.function.Function;
import java.util.stream.Collectors;
import java.util.stream.Stream;

// 리뷰 둘러보기 목록. 조건 조합마다 메서드를 늘리지 않도록 JPQL을 조건부로 조립
@Repository
public class ReviewBrowseRepository {

    // 곡 리뷰의 발매 연도는 곡 값, 모르면(0) 같은 iTunes 앨범의 값. 앨범 리뷰는 앨범 값.
    // 아티스트 리뷰는 연도·장르가 없어 두 조건이 있으면 빠짐
    private static final String RELEASE_YEAR = "coalesce(a.releaseYear, nullif(s.releaseYear, 0), sa.releaseYear)";
    private static final String RELEASE_YEAR_SQL = "coalesce(a.release_year, nullif(s.release_year, 0), sa.release_year)";

    // 반응마다 반감기 2일로 줄어드는 가중치. 오늘 1, 이틀 전 0.5, 6일 전 0.125
    private static final int HALF_LIFE_SECONDS = 2 * 24 * 60 * 60;

    // 별점만 남긴 평가는 빈 카드가 되므로 글 있는 리뷰만. JPQL·SQL 양쪽에서 같은 열 이름이라 공용.
    // 기준은 ReviewRepository.HAS_TEXT와 동일
    private static final String HAS_TEXT = "((r.headline is not null and trim(r.headline) <> '')"
            + " or (r.comment is not null and trim(r.comment) <> ''))";

    // 창 안 반응을 리뷰별로 모은 점수. 좋아요 1점, 댓글 단 사람 2점(여러 번 달아도 마지막 댓글 시각으로 한 번).
    // 리뷰 작성자 본인의 반응, 시각 모르는 좋아요(null), 삭제 댓글은 제외.
    // 리뷰를 쓴 시점은 묻지 않아 오래된 리뷰도 다시 오름
    private static final String TRENDING_SQL = """
            WITH reactions AS (
                SELECT l.review_id, CAST(1 AS double precision) AS weight, l.created_at AS reacted_at
                FROM review_likes l
                JOIN reviews rv ON rv.id = l.review_id
                WHERE l.created_at >= :since AND l.user_id IS DISTINCT FROM rv.user_id
                UNION ALL
                SELECT c.review_id, CAST(2 AS double precision) AS weight, max(c.created_at) AS reacted_at
                FROM review_comments c
                JOIN reviews rv ON rv.id = c.review_id
                WHERE c.deleted_at IS NULL AND c.created_at >= :since AND c.user_id IS DISTINCT FROM rv.user_id
                GROUP BY c.review_id, c.user_id
            ), scored AS (
                SELECT review_id,
                       sum(weight * power(0.5, greatest(CAST(extract(epoch FROM (CAST(:now AS timestamp) - reacted_at))
                           AS double precision), 0) / %1$d)) AS score,
                       max(reacted_at) AS last_reacted_at
                FROM reactions
                GROUP BY review_id
                HAVING count(*) >= :minReactions
            )
            SELECT %2$s
            FROM scored sc
            JOIN reviews r ON r.id = sc.review_id
            LEFT JOIN songs s ON s.id = r.song_id
            LEFT JOIN albums a ON a.id = r.album_id%3$s
            WHERE r.deleted_at IS NULL AND %4$s%5$s
            """;

    // 한 사람의 하루에서 몇 번째 글인지 매겨 앞의 몇 편만 남김. 순위·총 개수·다음 글을 한 번에 구해 쪽 번호와 접힌 수가 어긋나지 않음.
    // 작성자를 모르는 오래된 리뷰는 한 사람으로 묶이지 않도록 접지 않음
    private static final String LATEST_FOLDED_SQL = """
            FROM (
                SELECT r.id, r.created_at, r.user_id, row_number() OVER newest AS nth, count(*) OVER whole_day AS total,
                       lead(r.id, 1) OVER newest AS next1, lead(r.id, 2) OVER newest AS next2,
                       lead(r.id, 3) OVER newest AS next3
                FROM reviews r
                WHERE r.deleted_at IS NULL AND %1$s
                WINDOW whole_day AS (PARTITION BY r.user_id, CAST(r.created_at AS date)),
                       newest AS (PARTITION BY r.user_id, CAST(r.created_at AS date) ORDER BY r.id DESC)
            ) ranked
            WHERE nth <= %2$d OR user_id IS NULL
            """.formatted(HAS_TEXT, ReviewRepository.SHOWN_WRITTEN_PER_DAY);

    private final EntityManager entityManager;

    public ReviewBrowseRepository(EntityManager entityManager) {
        this.entityManager = entityManager;
    }

    // 작성자·대상은 같은 쿼리로 읽어 N+1 방지. 모두 단일 연관이라 페이지 자르기는 DB에서 처리
    public Page<Review> browse(ReviewBrowseFilter filter, ReviewOrder order, Pageable pageable) {
        String where = whereClause(filter);
        TypedQuery<Review> query = entityManager.createQuery(
                "select r from Review r left join fetch r.user left join fetch r.song s left join fetch r.album a"
                        + " left join fetch r.artist"
                        + yearJoin(filter) + where + " order by " + orderClause(order), Review.class);
        bind(query, filter);
        query.setFirstResult((int) pageable.getOffset());
        query.setMaxResults(pageable.getPageSize());
        List<Review> content = query.getResultList();

        return PageableExecutionUtils.getPage(content, pageable, () -> {
            TypedQuery<Long> count = entityManager.createQuery(
                    "select count(r) from Review r left join r.song s left join r.album a"
                            + yearJoin(filter) + where, Long.class);
            bind(count, filter);
            return count.getSingleResult();
        });
    }

    // 조건 없는 최신순. 한 사람이 하루에 많이 써도 목록을 다 차지하지 않도록 접고, 접은 나머지를 함께 돌려줌
    public FoldedPage browseLatestFolded(Pageable pageable) {
        Query rowQuery = entityManager.createNativeQuery("SELECT id, nth, total, next1, next2, next3, user_id\n"
                + LATEST_FOLDED_SQL + "ORDER BY created_at DESC, id DESC LIMIT :limit OFFSET :offset");
        rowQuery.setParameter("limit", pageable.getPageSize());
        rowQuery.setParameter("offset", pageable.getOffset());
        List<?> rows = rowQuery.getResultList();

        List<Long> ids = new ArrayList<>();
        Map<Long, Rest> restIds = new HashMap<>();
        for (Object row : rows) {
            Object[] columns = (Object[]) row;
            Long id = longOf(columns[0]);
            ids.add(id);
            long rest = longOf(columns[2]) - ReviewRepository.SHOWN_WRITTEN_PER_DAY;
            if (columns[6] != null && longOf(columns[1]) == ReviewRepository.SHOWN_WRITTEN_PER_DAY && rest > 0) {
                restIds.put(id, new Rest(rest, Stream.of(columns[3], columns[4], columns[5])
                        .filter(Objects::nonNull).map(this::longOf).toList()));
            }
        }

        List<Long> previewIds = restIds.values().stream().flatMap(rest -> rest.ids().stream()).toList();
        Map<Long, Review> reviews = findAllInOrder(Stream.concat(ids.stream(), previewIds.stream()).distinct().toList())
                .stream().collect(Collectors.toMap(Review::getId, Function.identity()));
        Map<Long, FoldedRest> rest = new HashMap<>();
        restIds.forEach((id, found) -> rest.put(id,
                new FoldedRest(found.count(), found.ids().stream().map(reviews::get).filter(Objects::nonNull).toList())));

        List<Review> content = ids.stream().map(reviews::get).filter(Objects::nonNull).toList();
        Page<Review> page = PageableExecutionUtils.getPage(content, pageable, () -> longOf(
                entityManager.createNativeQuery("SELECT count(*)\n" + LATEST_FOLDED_SQL).getSingleResult()));
        return new FoldedPage(page, rest);
    }

    private long longOf(Object value) {
        return ((Number) value).longValue();
    }

    // 순위와 같은 2단계: 점수·정렬·페이지는 네이티브 SQL로 id만 고르고, 리뷰는 id로 한 번에 읽음.
    // 마지막은 반응 시각·id로 순서 고정
    public Page<Review> browseTrending(ReviewBrowseFilter filter, TrendingWindow window, Pageable pageable) {
        String yearJoin = filter.yearFrom() == null
                ? ""
                : "\nLEFT JOIN albums sa ON sa.itunes_collection_id = s.itunes_collection_id";
        String where = trendingWhere(filter);

        Query idQuery = entityManager.createNativeQuery(
                TRENDING_SQL.formatted(HALF_LIFE_SECONDS, "sc.review_id", yearJoin, HAS_TEXT, where)
                        + "ORDER BY sc.score DESC, sc.last_reacted_at DESC, sc.review_id DESC\n"
                        + "LIMIT :limit OFFSET :offset");
        bindTrending(idQuery, filter, window);
        idQuery.setParameter("limit", pageable.getPageSize());
        idQuery.setParameter("offset", pageable.getOffset());
        List<Long> ids = ((List<?>) idQuery.getResultList()).stream()
                .map(id -> ((Number) id).longValue())
                .toList();

        return PageableExecutionUtils.getPage(findAllInOrder(ids), pageable, () -> {
            Query count = entityManager.createNativeQuery(
                    TRENDING_SQL.formatted(HALF_LIFE_SECONDS, "count(*)", yearJoin, HAS_TEXT, where));
            bindTrending(count, filter, window);
            return ((Number) count.getSingleResult()).longValue();
        });
    }

    private List<Review> findAllInOrder(List<Long> ids) {
        if (ids.isEmpty()) {
            return List.of();
        }
        List<Review> reviews = entityManager.createQuery(
                        "select r from Review r left join fetch r.user left join fetch r.song left join fetch r.album"
                                + " left join fetch r.artist where r.id in :ids", Review.class)
                .setParameter("ids", ids)
                .getResultList();
        Map<Long, Integer> position = new HashMap<>();
        for (int i = 0; i < ids.size(); i++) {
            position.put(ids.get(i), i);
        }
        return reviews.stream().sorted(Comparator.comparing(review -> position.get(review.getId()))).toList();
    }

    // browse의 JPQL 조건과 같은 규칙의 SQL판. 작성 시각 조건은 쓰지 않음
    private String trendingWhere(ReviewBrowseFilter filter) {
        StringBuilder where = new StringBuilder();
        if (filter.type() != null) {
            where.append(switch (filter.type()) {
                case SONG -> " AND r.song_id IS NOT NULL";
                case ALBUM -> " AND r.album_id IS NOT NULL";
                case ARTIST -> " AND r.artist_id IS NOT NULL";
            });
        }
        if (!filter.genreNames().isEmpty()) {
            where.append(" AND lower(coalesce(a.genre, s.genre)) IN (:genreNames)");
        }
        if (filter.yearFrom() != null) {
            where.append(" AND ").append(RELEASE_YEAR_SQL).append(" BETWEEN :yearFrom AND :yearTo");
        }
        return where.append('\n').toString();
    }

    private void bindTrending(Query query, ReviewBrowseFilter filter, TrendingWindow window) {
        query.setParameter("since", window.since());
        query.setParameter("now", window.now());
        query.setParameter("minReactions", window.minReactions());
        if (!filter.genreNames().isEmpty()) {
            query.setParameter("genreNames", filter.genreNames());
        }
        if (filter.yearFrom() != null) {
            query.setParameter("yearFrom", filter.yearFrom());
            query.setParameter("yearTo", filter.yearTo());
        }
    }

    private String whereClause(ReviewBrowseFilter filter) {
        StringBuilder where = new StringBuilder(" where r.deletedAt is null and " + HAS_TEXT);
        if (filter.type() != null) {
            where.append(switch (filter.type()) {
                case SONG -> " and r.song is not null";
                case ALBUM -> " and r.album is not null";
                case ARTIST -> " and r.artist is not null";
            });
        }
        if (!filter.genreNames().isEmpty()) {
            where.append(" and lower(coalesce(a.genre, s.genre)) in :genreNames");
        }
        if (filter.yearFrom() != null) {
            where.append(" and ").append(RELEASE_YEAR).append(" between :yearFrom and :yearTo");
        }
        if (filter.createdFrom() != null) {
            where.append(" and r.createdAt >= :createdFrom");
        }
        return where.toString();
    }

    // 앨범 연결은 연도 조건이 있을 때만. itunes_collection_id가 유일해 행이 늘지 않음
    private String yearJoin(ReviewBrowseFilter filter) {
        return filter.yearFrom() == null
                ? ""
                : " left join Album sa on sa.itunesCollectionId = s.itunesCollectionId";
    }

    // 마지막은 id로 순서 고정. 같은 값이 많아도 페이지 사이에 행이 겹치거나 빠지지 않음
    private String orderClause(ReviewOrder order) {
        return switch (order) {
            case POPULAR, WEEK -> "r.likeCount desc, r.commentCount desc, r.id desc";
            case LATEST -> "r.createdAt desc, r.id desc";
            case OLDEST -> "r.createdAt asc, r.id asc";
            case HIGHEST -> "r.ratingHalf desc, r.likeCount desc, r.id desc";
            case LOWEST -> "r.ratingHalf asc, r.likeCount desc, r.id desc";
            case TRENDING -> throw new IllegalArgumentException("요즘 뜨는순은 browseTrending으로 조회");
        };
    }

    private void bind(TypedQuery<?> query, ReviewBrowseFilter filter) {
        if (!filter.genreNames().isEmpty()) {
            query.setParameter("genreNames", filter.genreNames());
        }
        if (filter.yearFrom() != null) {
            query.setParameter("yearFrom", filter.yearFrom());
            query.setParameter("yearTo", filter.yearTo());
        }
        if (filter.createdFrom() != null) {
            query.setParameter("createdFrom", filter.createdFrom());
        }
    }

    // type이 null이면 모든 대상, yearFrom이 null이면 연도 조건 없음, createdFrom이 null이면 전체 기간.
    // 장르 이름은 소문자
    public record ReviewBrowseFilter(ReviewSubjectType type, List<String> genreNames, Integer yearFrom, Integer yearTo,
            LocalDateTime createdFrom) {

        public boolean isEmpty() {
            return type == null && genreNames.isEmpty() && yearFrom == null && createdFrom == null;
        }
    }

    // rest는 접은 나머지가 있는 리뷰의 id별 값
    public record FoldedPage(Page<Review> page, Map<Long, FoldedRest> rest) {
    }

    // 접은 수와 그중 최근 몇 편
    public record FoldedRest(long count, List<Review> preview) {
    }

    private record Rest(long count, List<Long> ids) {
    }

    // now는 감쇠 기준 시각, since는 반응을 모으는 창의 시작
    public record TrendingWindow(LocalDateTime now, LocalDateTime since, int minReactions) {
    }
}
