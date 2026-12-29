// more는 목록이 준 moreReviews. 이미 보인 글은 빼고 그보다 먼저 쓴 글만 받음
export const foldedReviewsUrl = (actorId, { date, afterReviewId }) => `/api/reviews/folded?actorId=${actorId}&date=${date}&after=${afterReviewId}`

// 위에 크게 실은 리뷰를 목록에서 뺌. 그 리뷰에 접힌 묶음이 달려 있으면 같은 사람의 바로 앞 리뷰로 옮기고, 앞 리뷰가 이 쪽에 없으면 빼지 않음
export function withoutFeatured(reviews, featured) {
    const at = featured ? reviews.findIndex((review) => review.id === featured.id) : -1
    if (at < 0) return reviews
    const more = reviews[at].moreReviews
    const before = more ? reviews.findLastIndex((review, index) => index < at && review.userId === featured.userId) : -1
    if (more && before < 0) return reviews
    return reviews
        .map((review, index) => (index === before ? { ...review, moreReviews: more } : review))
        .filter((review) => review.id !== featured.id)
}
