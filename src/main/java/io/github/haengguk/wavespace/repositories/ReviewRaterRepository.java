package io.github.haengguk.wavespace.repositories;

import io.github.haengguk.wavespace.models.Review;
import io.github.haengguk.wavespace.models.ReviewSubjectType;
import jakarta.persistence.EntityManager;
import jakarta.persistence.TypedQuery;
import org.springframework.stereotype.Repository;

import java.util.List;

// 한 곡·앨범·아티스트를 평가한 사람. 대상마다 메서드를 늘리지 않도록 JPQL의 대상 조건만 바꿔 조립.
// 탈퇴한 회원은 이름과 프로필이 없어 목록에서 빼고 인원에만 포함
@Repository
public class ReviewRaterRepository {

    private static final String RATER = "select review from Review review join fetch review.user rater where ";
    private static final String LIVE_RATER = " and rater.deletedAt is null";
    private static final String FOLLOWED = " and exists (select follow.id from Follow follow"
            + " where follow.follower.id = :viewerId and follow.followee.id = rater.id)";
    private static final String WITHOUT_TEXT = " and not " + ReviewRepository.HAS_TEXT;
    // 같은 시각끼리는 id로 순서를 고정해 페이지 경계에서 중복·누락 방지
    private static final String LATEST_FIRST = " order by review.createdAt desc, review.id desc";

    private final EntityManager entityManager;

    public ReviewRaterRepository(EntityManager entityManager) {
        this.entityManager = entityManager;
    }

    // ratingHalf가 null이면 모든 별점
    public RaterCount countRatingOnly(RaterTarget target, Byte ratingHalf) {
        TypedQuery<RaterCount> query = entityManager.createQuery("select new io.github.haengguk.wavespace.repositories.RaterCount("
                        + "count(review), count(case when rater.id is not null and rater.deletedAt is null then 1 end))"
                        + " from Review review left join review.user rater where " + on(target)
                        + ratingOnly(ratingHalf), RaterCount.class)
                .setParameter("targetIds", target.ids());
        return withRating(query, ratingHalf).getSingleResult();
    }

    public List<Review> findRatingOnly(RaterTarget target, Byte ratingHalf, int offset, int limit) {
        return withRating(reviews(RATER + on(target) + LIVE_RATER + ratingOnly(ratingHalf), target, limit), ratingHalf)
                .setFirstResult(offset)
                .getResultList();
    }

    public List<Review> findRatingOnlyFollowedBy(Long viewerId, RaterTarget target, Byte ratingHalf, int limit) {
        return withRating(reviews(RATER + on(target) + LIVE_RATER + ratingOnly(ratingHalf) + FOLLOWED, target, limit),
                ratingHalf)
                .setParameter("viewerId", viewerId)
                .getResultList();
    }

    // 글 있는 리뷰와 별점만 남긴 평가 모두
    public List<Review> findFollowedBy(Long viewerId, RaterTarget target, int limit) {
        return reviews(RATER + on(target) + LIVE_RATER + FOLLOWED, target, limit)
                .setParameter("viewerId", viewerId)
                .getResultList();
    }

    private TypedQuery<Review> reviews(String jpql, RaterTarget target, int limit) {
        return entityManager.createQuery(jpql + LATEST_FIRST, Review.class)
                .setParameter("targetIds", target.ids())
                .setMaxResults(limit);
    }

    private static String ratingOnly(Byte ratingHalf) {
        return ratingHalf == null ? WITHOUT_TEXT : " and review.ratingHalf = :ratingHalf" + WITHOUT_TEXT;
    }

    private static <T> TypedQuery<T> withRating(TypedQuery<T> query, Byte ratingHalf) {
        return ratingHalf == null ? query : query.setParameter("ratingHalf", ratingHalf);
    }

    private String on(RaterTarget target) {
        return switch (target.type()) {
            case SONG -> "review.song.id";
            case ALBUM -> "review.album.id";
            case ARTIST -> "review.artist.id";
        } + " in :targetIds and review.deletedAt is null";
    }

    // ids는 iTunes 번호가 아닌 songs·albums·artists 행 번호. 곡은 같은 곡의 모든 판, 앨범과 아티스트는 하나
    public record RaterTarget(ReviewSubjectType type, List<Long> ids) {
    }
}
