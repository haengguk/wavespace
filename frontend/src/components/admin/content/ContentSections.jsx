import { Skeleton } from '../../ui'
import BarSeries from '../charts/BarSeries'
import ChartCard from '../charts/ChartCard'
import KpiCard, { KpiGrid } from '../charts/KpiCard'
import LineSeries from '../charts/LineSeries'
import Meter from '../charts/Meter'
import Waterfall from '../charts/Waterfall'
import { PERCENT_FROM, shareText } from '../charts/chartFormat'
import { seriesAmount, seriesStats } from '../charts/timeSeries'
import { formatCount } from '../../../utils/adminStats'

// 평균 별점은 아래 추이 차트와 같은 소수 한 자리
const ratingText = (value) => value.toFixed(1)

// 별점은 0.5~5, 눈금은 0~5 고정(위아래로 늘여 작은 차이를 키우지 않음)
const RATING_DOMAIN = [0, 5]

// 숨김은 드물어 1% 미만이 흔하므로 소수 한 자리. 10개 전에는 n/N(작은 표본 규칙)
function hiddenText(hidden, created) {
    if (created < PERCENT_FROM) return shareText(hidden, created)
    const percent = (hidden / created) * 100
    return percent > 0 && percent < 1 ? `${percent.toFixed(1)}%` : `${Math.round(percent)}%`
}

// 10개 전에는 비율 대신 큰 숫자 자리에 개수, 단위 자리에 "/전체"(작은 표본 규칙)
function shareCard(share) {
    if (share.of === 0) return { value: null, unit: '' }
    if (share.ratio == null) return { value: share.count, unit: `/${formatCount(share.of)}` }
    return { value: Math.round(share.ratio * 100), unit: '%' }
}

export function ContentKpis({ data }) {
    const { textReviews, rating, reviewLikes, publicLists, hidden, range } = data
    const text = shareCard(textReviews)
    const lists = shareCard(publicLists)
    const compareLabel = `이전 ${range.days}일`
    return (
        <KpiGrid>
            <KpiCard
                label="글을 쓴 리뷰"
                value={text.value}
                unit={text.unit}
                note={textReviews.of > 0 ? `리뷰 ${formatCount(textReviews.of)}개 중` : '이 기간 리뷰 없음'}
            />
            <KpiCard
                label="평균 별점"
                value={rating.average}
                previous={rating.previous}
                unit="점"
                format={ratingText}
                compareLabel={compareLabel}
                note={rating.rated > 0 ? `리뷰 ${formatCount(rating.rated)}개` : '이 기간 리뷰 없음'}
            />
            <KpiCard label="리뷰 좋아요" value={reviewLikes.value} previous={reviewLikes.previous} unit="개" compareLabel={compareLabel} />
            <KpiCard
                label="공개 리스트"
                value={lists.value}
                unit={lists.unit}
                note={publicLists.of > 0 ? `지금 리스트 ${formatCount(publicLists.of)}개 중` : '리스트 없음'}
            />
            <div className="col-span-full bg-[var(--mb-fill)] px-4 py-4 md:px-5">
                {hidden.created > 0 ? (
                    <Meter
                        label="새로 쓴 것 대비 관리자가 숨긴 것"
                        value={hidden.hidden}
                        max={hidden.created}
                        valueText={`${hiddenText(hidden.hidden, hidden.created)} · ${formatCount(hidden.hidden)}개`}
                    />
                ) : (
                    <p className="flex flex-wrap items-baseline justify-between gap-x-3 text-sm">
                        <span className="text-mb-text">새로 쓴 것 대비 관리자가 숨긴 것</span>
                        <span className="text-mb-text-2">
                            {hidden.hidden > 0 ? `새로 쓴 것 없이 ${formatCount(hidden.hidden)}개를 숨겼습니다` : '이 기간에 새로 쓴 것이 없습니다'}
                        </span>
                    </p>
                )}
            </div>
        </KpiGrid>
    )
}

export function ContentKpiSkeleton() {
    return <Skeleton height={190} borderRadius={14} />
}

export function RatingTrendCard({ data, className = '' }) {
    const { rating, ratingTrend, unit, range } = data
    const points = ratingTrend.map((point) => ({ date: point.date, value: point.average, count: point.rated }))
    const hasValue = points.some((point) => point.value != null)
    return (
        <ChartCard
            title="평균 별점 추이"
            meta={rating.average != null ? `이 기간 ${rating.average.toFixed(1)}점` : null}
            note={hasValue && `리뷰가 없는 ${unit === 'WEEK' ? '주' : '날'}은 선을 끊습니다. 전체 평균은 지금 남은 리뷰로 계산합니다`}
            table={hasValue}
            className={className}
        >
            <LineSeries
                title="평균 별점 추이"
                points={points}
                domain={RATING_DOMAIN}
                unit={unit}
                noun="점"
                countNoun="개"
                baseline={rating.overall != null ? { value: rating.overall, label: '전체 평균' } : null}
                periodLabel={`최근 ${range.days}일`}
                emptyText="이 기간에 리뷰가 없습니다"
                height={160}
            />
        </ChartCard>
    )
}

// 작성자가 지운 것과 관리자가 숨긴 것을 나눔. 숨김도 리뷰를 지우는 방식이라 둘을 합치면 관리 조치가 안 보임
export function ReviewFlowCard({ flow, className = '' }) {
    const moved = flow.created + flow.deleted + flow.hidden > 0
    return (
        <ChartCard title="리뷰 수 변화" meta="이 기간" table={flow.start + flow.end > 0 || moved} className={className}>
            <Waterfall
                title="리뷰 수 변화"
                noun="개"
                steps={[
                    { key: 'start', label: '기간 초', value: flow.start, kind: 'total' },
                    { key: 'created', label: '새로 씀', value: flow.created, kind: 'delta' },
                    { key: 'deleted', label: '작성자가 지움', value: -flow.deleted, kind: 'delta' },
                    { key: 'hidden', label: '관리자가 숨김', value: -flow.hidden, kind: 'delta' },
                    { key: 'end', label: '지금', value: flow.end, kind: 'total' },
                ]}
            />
        </ChartCard>
    )
}

export function LikesCard({ data, className = '' }) {
    const { likes, unit, range } = data
    const empty = seriesStats(likes).max === 0
    return (
        <ChartCard
            title="리뷰 좋아요"
            meta={empty ? null : seriesAmount({ points: likes, unit, noun: '개' })}
            note="좋아요 시각을 남기기 전에 누른 좋아요는 세지 않습니다"
            table={!empty}
            className={className}
        >
            <BarSeries
                title="리뷰 좋아요"
                points={likes}
                unit={unit}
                noun="개"
                periodLabel={`최근 ${range.days}일`}
                emptyText="이 기간에 누른 좋아요가 없습니다"
                height={120}
                heading={false}
            />
        </ChartCard>
    )
}
