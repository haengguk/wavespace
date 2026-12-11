import { Children } from 'react'
import Skeleton from './Skeleton'

const GRID = 'grid grid-cols-2 gap-x-4 gap-y-8 sm:grid-cols-3 md:grid-cols-4 md:gap-x-6 lg:grid-cols-6'

// 커버 격자. 휴대폰 2열에서 넓은 화면 6열까지. 선반(Shelf)과 같은 커버 크기·간격
export default function CoverGrid({ label, className = '', children, ...rest }) {
    return (
        <ul aria-label={label} className={`${GRID} ${className}`} {...rest}>
            {Children.toArray(children).map((child) => <li key={child.key} className="min-w-0">{child}</li>)}
        </ul>
    )
}

export function CoverGridSkeleton({ count = 12 }) {
    return (
        <div className={GRID} aria-busy="true">
            {Array.from({ length: count }, (_, index) => (
                <div key={index}>
                    <Skeleton height="auto" borderRadius={10} style={{ aspectRatio: '1 / 1' }} />
                    <Skeleton width="80%" height={18} className="mt-2" />
                    <Skeleton width="50%" height={14} />
                </div>
            ))}
        </div>
    )
}
