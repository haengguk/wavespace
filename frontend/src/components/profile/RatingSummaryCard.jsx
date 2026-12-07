import { useApiData } from '../../hooks/useApiData'
import { Button, Card, ErrorNotice, RatingHistogram, Skeleton } from '../ui'

// 리뷰 탭 맨 위에 두는 평균·분포 카드. 리뷰가 없으면 아무것도 그리지 않아 호출한 쪽의 빈 상태가 보이게 한다.
export default function RatingSummaryCard({ url, className = '' }) {
    const { data, state, retry } = useApiData(url)

    if (state === 'loading') return <Skeleton height={168} borderRadius={8} className={className} />

    if (state === 'error') {
        return (
            <div className={`flex items-center gap-2 ${className}`}>
                <ErrorNotice>평점 통계를 불러오지 못했습니다.</ErrorNotice>
                <Button variant="ghost" className="h-11 px-3" onClick={retry}>다시 시도</Button>
            </div>
        )
    }

    if (!data || data.count === 0) return null

    return (
        <Card className={`flex flex-col gap-4 md:flex-row md:items-center md:gap-10 ${className}`}>
            <p className="text-mb-text-2 md:w-[260px] md:shrink-0">
                <span className="text-stat font-bold text-mb-text">평균 {Number(data.average).toFixed(1)}</span>
                {' '}/ 5 · 리뷰 <b className="font-semibold text-mb-text">{data.count}</b>개
            </p>
            <RatingHistogram distribution={data.distribution} unit="건" className="min-w-0 md:max-w-[360px] md:flex-1" />
        </Card>
    )
}
