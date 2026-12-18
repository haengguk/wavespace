import { Star, X } from 'lucide-react'
import { formatRating } from '../../utils/rating'

// 리뷰 화면 정렬 줄 오른쪽의 '4.5점만 보기 ×'. 누르면 필터 해제
export default function RatingFilterChip({ rating, onClear }) {
    if (rating == null) return null
    return (
        <button
            type="button"
            onClick={onClear}
            aria-label={`${formatRating(rating)}점 필터 해제`}
            className="relative inline-flex h-9 items-center gap-1.5 rounded-full bg-mb-accent px-3.5 text-sm font-semibold text-mb-accent-ink before:absolute before:-inset-y-1 before:inset-x-0 before:content-[''] hover:bg-mb-accent-hover"
        >
            <Star className="h-3.5 w-3.5 fill-current" aria-hidden="true" />
            {formatRating(rating)}점만 보기
            <X className="h-3.5 w-3.5" aria-hidden="true" />
        </button>
    )
}
