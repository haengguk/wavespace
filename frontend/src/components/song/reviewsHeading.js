import { formatRating } from '../../utils/rating'

// 리뷰 화면 제목(SectionHeader)의 값. 수를 모르면 생략.
// 고른 별점은 정렬 줄의 알약이 보여 주므로 제목에서는 읽는 이름에만 남김.
// 별점 분포는 별점만 남긴 평가까지 센 수라, 필터 중에는 끝까지 받은 목록(complete)에서 보이는 글 리뷰만 셈
export default function reviewsHeading({ name, writtenCount, ratingFilter, shownCount, complete }) {
    const filtered = ratingFilter != null
    return {
        context: filtered ? `${name} ${formatRating(ratingFilter)}점` : name,
        title: '리뷰',
        count: filtered ? (complete ? shownCount : null) : writtenCount,
    }
}
