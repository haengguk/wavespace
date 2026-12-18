import { Star } from 'lucide-react'
import { formatAverage } from '../../utils/rating'
import { Button, Card, ErrorNotice, RatingHistogram, Skeleton } from '../ui'

// 곡·앨범·아티스트 리뷰 화면 위쪽의 별점 분포. lg부터는 옆 칸에 같은 분포가 있으므로 부르는 쪽에서 숨김.
// 평가가 없으면 빈 상태가 대신 말하므로 분포를 그리지 않음. onSelectRating이 있으면 막대로 별점을 고르고 바꿈.
// children: 구분선 아래에 붙는 내 평점. 첫 평가를 남기거나 마지막 평가를 지워도 별 입력이 이어지도록 평가가 없을 때도 같은 자리에 남김
export default function RatingDistributionCard({ summary, failed, onRetry, selectedRating = null, onSelectRating, className = '', children }) {
    if (!summary) {
        return failed ? (
            <div className={`flex items-center gap-2 ${className}`}>
                <ErrorNotice>별점 분포를 불러오지 못했습니다.</ErrorNotice>
                <Button variant="ghost" size="sm" onClick={onRetry}>다시 시도</Button>
            </div>
        ) : (
            <div className={`${children ? 'h-[271px] md:h-[279px]' : 'h-[170px] md:h-[178px]'} ${className}`}><Skeleton height="100%" borderRadius={18} /></div>
        )
    }
    const rated = summary.reviewCount > 0
    if (!rated && !children) return null
    return (
        <Card className={className}>
            {rated && (
                <div className="mb-3 flex items-baseline justify-between gap-3">
                    <h2 className="text-lead font-semibold text-mb-text">별점 분포</h2>
                    <p className="flex items-center gap-1 text-sm text-mb-text-2 tabular-nums">
                        <Star className="h-3.5 w-3.5 fill-mb-star text-mb-star-edge" aria-hidden="true" />
                        <b className="font-semibold text-mb-text">{formatAverage(summary.averageRating)}</b> / 5 · 평가 {summary.reviewCount}
                    </p>
                </div>
            )}
            {rated && <RatingHistogram compact distribution={summary.distribution} selectedRating={selectedRating} onSelectRating={onSelectRating} />}
            {children && <div className={rated ? 'mt-3 border-t border-mb-border pt-1' : ''}>{children}</div>}
        </Card>
    )
}
