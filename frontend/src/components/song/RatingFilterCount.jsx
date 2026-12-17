import { RATING_VALUES, distributionCounts, formatRating } from '../../utils/rating'

// 1024px 미만 리뷰 화면에서 고른 별점의 인원. 위쪽 낮은 분포에는 안내 문장이 없고 터치는 툴팁으로 볼 틈이 없어 글로 남김.
// lg부터는 옆 칸의 분포가 같은 수를 보임
export default function RatingFilterCount({ distribution, rating }) {
    const count = distributionCounts(distribution)[RATING_VALUES.indexOf(rating)]
    if (!count) return null
    return (
        <p className="mt-3 text-sm text-mb-text-2 lg:hidden">
            {formatRating(rating)}점을 준 사람은 {count}명입니다.
        </p>
    )
}
