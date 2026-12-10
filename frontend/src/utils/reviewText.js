// 별점만 남긴 평가와 글이 있는 리뷰 구분. 제목이나 본문 중 하나라도 있으면 리뷰
export const hasReviewText = (review) => Boolean(review?.comment?.trim() || review?.headline?.trim())
