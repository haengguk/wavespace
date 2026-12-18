import StarIcon from './StarIcon'
import { formatRating, roundToHalf } from '../../utils/rating'

const SIZES = { compact: 'h-3.5 w-3.5 sm:h-4 sm:w-4', sm: 'h-4 w-4', md: 'h-5 w-5', lg: 'h-8 w-8' }

export default function RatingStars({ value = 0, size = 'md', className = '' }) {
    const rounded = roundToHalf(value)
    return (
        <span className={`inline-flex items-center gap-0.5 ${className}`} role="img" aria-label={`5점 만점에 ${formatRating(rounded)}점`}>
            {[1, 2, 3, 4, 5].map((n) => (
                <StarIcon key={n} fill={Math.min(Math.max(rounded - (n - 1), 0), 1)} className={SIZES[size]} />
            ))}
        </span>
    )
}
