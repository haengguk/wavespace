// 리뷰 응답(평면)을 피드 항목 모양으로 맞춰 홈 타임라인·리뷰 탐색·프로필이 같은 카드(FeedItem)로 그림
export const reviewAsFeedItem = (review) => ({
    type: 'REVIEW',
    actor: { id: review.userId, username: review.username, avatarPath: review.avatarPath, operator: review.operator },
    review,
    createdAt: review.createdAt,
})
