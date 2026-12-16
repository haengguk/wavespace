import { RATING_VALUES, distributionCounts, formatRating } from '../../utils/rating'

// 별점을 골라 연 리뷰 화면에서 그 막대의 인원. 터치는 막대를 누르면 바로 이 화면이 열려 툴팁으로 볼 틈이 없으므로 글로 남김.
// 마우스는 막대 툴팁, lg부터는 옆 칸의 분포가 같은 수를 보임
export default function RatingFilterCount({ distribution, rating }) {
    const count = distributionCounts(distribution)[RATING_VALUES.indexOf(rating)]
    if (!count) return null
    return (
        <p className="mt-3 text-sm text-mb-text-2 lg:hidden [@media(hover:hover)]:hidden">
            {formatRating(rating)}점을 준 사람은 {count}명입니다.
        </p>
    )
}
