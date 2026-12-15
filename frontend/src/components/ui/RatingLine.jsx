import RatingStars from './RatingStars'
import { formatRating, roundToHalf } from '../../utils/rating'

// 작은 별만으로는 반 별 판독이 어려워 숫자 병기. 읽는 문구는 별의 aria-label이 맡아 숫자는 숨김
export default function RatingLine({ value, size, className = '' }) {
    return (
        <span className={`inline-flex items-center gap-1.5 ${className}`}>
            <RatingStars value={value} size={size} />
            <span aria-hidden="true" className="text-sm font-semibold tabular-nums text-mb-text">{formatRating(roundToHalf(value))}</span>
        </span>
    )
}
