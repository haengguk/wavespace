import { Skeleton } from '../ui'

// 흰 바탕 헤어라인 피드. 홈 타임라인·리뷰 탐색·프로필 리뷰가 같은 틀을 씀.
// 선은 항목 아래에 하나씩 두고 지운 항목(빈 li)은 감춰, 어느 항목을 지워도 선이 겹치지 않음
export default function FeedList({ ref, className = '', children }) {
    return (
        <ul ref={ref} className={`border-t border-mb-border [&>li:empty]:hidden [&>li]:border-b [&>li]:border-mb-border ${className}`}>
            {children}
        </ul>
    )
}

// showSubject는 FeedReview와 같은 뜻
export function FeedSkeleton({ count = 3, showSubject = true, className = '' }) {
    return (
        <div aria-busy="true" className={`divide-y divide-mb-border border-y border-mb-border ${className}`}>
            {Array.from({ length: count }, (_, index) => (
                <div key={index} className="py-6">
                    <div className="flex h-7 items-center gap-2">
                        <Skeleton circle width={28} height={28} />
                        <Skeleton width={140} height={14} />
                    </div>
                    {showSubject && (
                        <div className="mt-3.5 flex items-center gap-3.5 md:gap-4">
                            <Skeleton containerClassName="h-[60px] w-[60px] shrink-0 leading-none md:h-[72px] md:w-[72px]" height="100%" borderRadius={10} />
                            <div className="min-w-0 flex-1">
                                <Skeleton width="45%" height={18} />
                                <Skeleton width="30%" height={14} />
                            </div>
                            <Skeleton circle width={44} height={44} />
                        </div>
                    )}
                    <Skeleton containerClassName="mt-3.5 block" width={112} height={16} />
                    <Skeleton containerClassName="mt-2.5 block max-w-[65ch]" count={2} />
                </div>
            ))}
        </div>
    )
}
