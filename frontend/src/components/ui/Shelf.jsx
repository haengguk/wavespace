import { Children } from 'react'
import Skeleton from './Skeleton'

// 커버 선반. md부터 격자(열 수는 columns), 그 아래는 가로로 넘기는 줄(다음 카드가 살짝 보이게).
// 카드 밖으로 넓힌 누르는 영역(아티스트 링크) 때문에 줄이 세로로도 움직여 화면 스크롤을 가로채지 않도록 세로 잠금
export default function Shelf({ label, columns = 'md:grid-cols-3 lg:grid-cols-6', itemClassName = 'w-[42%]', className = '', children }) {
    return (
        <ul
            aria-label={label}
            className={`-mx-5 flex snap-x snap-mandatory scroll-px-5 gap-3.5 overflow-x-auto overflow-y-hidden px-5 mb-scrollbar-none md:mx-0 md:grid md:scroll-px-0 md:gap-6 md:overflow-visible md:px-0 ${columns} ${className}`}
        >
            {Children.toArray(children).map((child) => (
                <li key={child.key} className={`${itemClassName} min-w-0 shrink-0 snap-start md:w-auto`}>{child}</li>
            ))}
        </ul>
    )
}

// 받은 뒤 아래가 밀리지 않도록 CoverCard와 같은 글자 크기·줄 높이(제목 · 아티스트 · 별점)로 자리 확보.
// 격자·가로 줄 모두 가장 높은 카드가 줄 높이를 정하므로, 제목이 두 줄로 접히는 카드가 섞이는 선반은 첫 칸만 titleLines={2}
export function ShelfSkeleton({ count = 6, titleLines = 1 }) {
    return (
        <div aria-busy="true">
            <Shelf>
                {Array.from({ length: count }, (_, index) => (
                    <div key={index}>
                        <Skeleton height="auto" borderRadius={10} className="align-top" style={{ aspectRatio: '1 / 1' }} />
                        <p className="mt-2 font-semibold leading-snug"><Skeleton count={index === 0 ? titleLines : 1} width="80%" className="align-middle" /></p>
                        <p className="text-sm"><Skeleton width="55%" className="align-middle" /></p>
                        <p className="mt-1 text-sm"><Skeleton width="45%" className="align-middle" /></p>
                    </div>
                ))}
            </Shelf>
        </div>
    )
}
