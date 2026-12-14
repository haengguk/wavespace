import { formatCount } from '../../../utils/adminStats'
import ChartCard from '../charts/ChartCard'
import KpiCard, { KpiGrid } from '../charts/KpiCard'
import SegmentBar from '../charts/SegmentBar'
import StackedBars from '../charts/StackedBars'
import { shareText } from '../charts/chartFormat'
import { seriesStats } from '../charts/timeSeries'
import { categoryTone } from '../charts/vizColors'

// 합계 카드. 막대는 최근 12주 주마다 새로 생긴 수(합계와 같은 기준)
const KPIS = [
    { key: 'reviews', label: '평가·리뷰', unit: '개' },
    { key: 'posts', label: '글', unit: '개' },
    { key: 'comments', label: '댓글', unit: '개' },
    { key: 'lists', label: '리스트', unit: '개' },
    { key: 'listens', label: '들은 기록', unit: '곡' },
    { key: 'followers', label: '팔로워', unit: '명' },
]

// 활동 구성은 쓴 것만. 들은 기록·팔로워는 단위가 달라 함께 쌓지 않음
const WRITING_SERIES = [
    { key: 'reviews', label: '평가·리뷰' },
    { key: 'posts', label: '글' },
    { key: 'comments', label: '댓글' },
    { key: 'lists', label: '리스트' },
]

// 디깅 탭 판단 구성과 같은 순서·색
const DIG_ACTIONS = [
    { key: 'save', label: '담음' },
    { key: 'skip', label: '넘김' },
    { key: 'rate', label: '평가' },
]

function DigActions({ digActions }) {
    const parts = DIG_ACTIONS.map((item, index) => ({ ...item, value: digActions[item.key], tone: categoryTone(index) }))
    const total = parts.reduce((sum, part) => sum + part.value, 0)
    return (
        <div className="col-span-2 bg-[var(--mb-fill)] px-4 py-4 md:col-span-3 md:px-5 xl:col-span-6">
            <p className="flex flex-wrap items-baseline justify-between gap-x-3 text-sm">
                <span className="text-mb-text">디깅 판단</span>
                <span className="tabular-nums text-mb-text-2">
                    {total > 0 ? `${formatCount(total)}곡 · 담음 ${shareText(digActions.save, total)}` : null}
                </span>
            </p>
            <SegmentBar title="디깅 판단" parts={parts} noun="곡" emptyText="아직 디깅에서 판단한 곡이 없습니다" className="mt-2" />
        </div>
    )
}

export function ActivityKpis({ user }) {
    const { activity, weeklyActivity, digActions } = user
    return (
        <div>
            <KpiGrid columns={6}>
                {KPIS.map((kpi) => (
                    <KpiCard
                        key={kpi.key}
                        label={kpi.label}
                        value={activity[kpi.key]}
                        unit={kpi.unit}
                        note={kpi.key === 'followers' ? `팔로잉 ${formatCount(activity.following)}명` : null}
                        trend={weeklyActivity.map((week) => week[kpi.key])}
                    />
                ))}
                <DigActions digActions={digActions} />
            </KpiGrid>
            <p className="mt-2 text-sm text-mb-text-2">카드 아래 막대는 최근 12주, 주마다 새로 생긴 수</p>
        </div>
    )
}

export function ActivityMixCard({ weeklyActivity }) {
    const series = WRITING_SERIES.map((item, index) => ({
        ...item,
        tone: categoryTone(index),
        points: weeklyActivity.map((week) => ({ date: week.weekStart, value: week[item.key] })),
    }))
    const total = series.reduce((sum, item) => sum + seriesStats(item.points).total, 0)
    return (
        <ChartCard title="주별 작성" meta={total > 0 ? `최근 12주 ${formatCount(total)}개` : null} table={total > 0}>
            <StackedBars
                title="주별 작성"
                series={series}
                unit="WEEK"
                noun="개"
                periodLabel="최근 12주"
                emptyText="최근 12주 동안 쓴 것이 없습니다"
                height={140}
            />
        </ChartCard>
    )
}
