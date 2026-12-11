import { Children } from 'react'
import Skeleton from './Skeleton'

// 커버 선반. md부터 격자(열 수는 columns), 그 아래는 가로로 넘기는 줄(다음 카드가 살짝 보이게)
export default function Shelf({ label, columns = 'md:grid-cols-3 lg:grid-cols-6', itemClassName = 'w-[42%]', className = '', children }) {
    return (
        <ul
            aria-label={label}
            className={`-mx-5 flex snap-x snap-mandatory scroll-px-5 gap-3.5 overflow-x-auto px-5 mb-scrollbar-none md:mx-0 md:grid md:scroll-px-0 md:gap-6 md:overflow-visible md:px-0 ${columns} ${className}`}
        >
            {Children.toArray(children).map((child) => (
                <li key={child.key} className={`${itemClassName} min-w-0 shrink-0 snap-start md:w-auto`}>{child}</li>
            ))}
        </ul>
    )
}

export function ShelfSkeleton({ count = 6 }) {
    return (
        <div aria-busy="true">
            <Shelf>
                {Array.from({ length: count }, (_, index) => (
                    <div key={index}>
                        <Skeleton height="auto" borderRadius={10} style={{ aspectRatio: '1 / 1' }} />
                        <Skeleton width="70%" className="mt-2" />
                    </div>
                ))}
            </Shelf>
        </div>
    )
}
