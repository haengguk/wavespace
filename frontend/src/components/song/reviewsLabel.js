import { formatRating } from '../../utils/rating'

// 리뷰 화면 제목에서 대상 이름 뒤에 붙는 말. 수를 모르면 생략.
// 별점 분포는 별점만 남긴 평가까지 센 수라, 필터 중에는 끝까지 받은 목록(complete)에서 보이는 글 리뷰만 셈
export default function reviewsLabel({ writtenCount, ratingFilter, shownCount, complete }) {
    const label = ratingFilter == null ? '리뷰' : `${formatRating(ratingFilter)}점 리뷰`
    const count = ratingFilter == null ? writtenCount : complete ? shownCount : null
    return count == null ? label : `${label} ${count}`
}
