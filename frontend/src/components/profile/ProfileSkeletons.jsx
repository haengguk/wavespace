import { Skeleton } from '../ui'
import { PROFILE_COVER_GRID, PROFILE_PICKS_GRID } from './profileLayout'

// 프로필 본문이 오기 전. 첫 구역인 최애 네 칸 자리(lg부터 오른쪽 320px 칸과 사이 간격을 비움)
export function ProfileBodySkeleton() {
    return (
        <div className="lg:mr-[368px]">
            <Skeleton width={80} height={28} className="mb-4" />
            <div className={PROFILE_PICKS_GRID}>
                {Array.from({ length: 4 }, (_, index) => (
                    <Skeleton key={index} height="auto" borderRadius={10} style={{ aspectRatio: '1 / 1' }} />
                ))}
            </div>
        </div>
    )
}

export function CoverTabSkeleton({ count = 10 }) {
    return (
        <div className={PROFILE_COVER_GRID} aria-busy="true">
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

// 게시글·들은 기록 줄. cover면 왼쪽에 52px 커버 자리
export function RowTabSkeleton({ count = 5, cover = false }) {
    return (
        <div aria-busy="true" className="divide-y divide-mb-border border-y border-mb-border">
            {Array.from({ length: count }, (_, index) => (
                <div key={index} className={`flex items-center gap-4 ${cover ? 'py-2.5' : 'py-4'}`}>
                    {cover && (
                        <>
                            <Skeleton width={24} height={36} containerClassName="w-10 leading-none sm:w-12" />
                            <Skeleton width={52} height={52} borderRadius={6} containerClassName="leading-none" />
                        </>
                    )}
                    <div className="min-w-0 flex-1">
                        <Skeleton height={18} width="45%" />
                        <Skeleton height={14} width="25%" />
                    </div>
                </div>
            ))}
        </div>
    )
}
