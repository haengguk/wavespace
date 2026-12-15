import { Skeleton } from '../../ui'
import BarList from '../charts/BarList'
import ChartCard from '../charts/ChartCard'
import Funnel from '../charts/Funnel'
import KpiCard, { KpiGrid } from '../charts/KpiCard'
import Meter from '../charts/Meter'
import SegmentBar from '../charts/SegmentBar'
import StackedBars from '../charts/StackedBars'
import { PERCENT_FROM, biggestDrop, shareText } from '../charts/chartFormat'
import { seriesStats } from '../charts/timeSeries'
import { categoryTone } from '../charts/vizColors'
import { formatCount, formatMonthDay } from '../../../utils/adminStats'
import { sourceItems } from './digStats'

// 10건 전에는 비율 대신 n/N(작은 표본 규칙). 판단이 없으면 값 없음
function saveRateCard(share) {
    if (share.of === 0) return { value: null, unit: '', note: '이 기간 판단 없음' }
    if (share.ratio == null) {
        return { value: share.count, unit: `/${formatCount(share.of)}`, note: `판단 ${PERCENT_FROM}건부터 비율로 봅니다` }
    }
    return { value: Math.round(share.ratio * 100), unit: '%', note: `판단 ${formatCount(share.of)}건 중 ${formatCount(share.count)}건` }
}

export function DigKpis({ data }) {
    const { week, judgements, saveShare, neighborPairs, range } = data
    const saveRate = saveRateCard(saveShare)
    const cell = 'col-span-full bg-[var(--mb-fill)] px-4 py-4 md:col-span-2 md:px-5'
    return (
        <KpiGrid>
            <KpiCard
                label="이번 주 묶음"
                value={week.digs}
                unit="개"
                note={`${formatMonthDay(week.weekStart)} 월요일부터`}
            />
            <KpiCard
                label="판단"
                value={judgements.value}
                previous={judgements.previous}
                unit="건"
                compareLabel={`이전 ${range.days}일`}
            />
            <KpiCard label="담음률" value={saveRate.value} unit={saveRate.unit} note={saveRate.note} />
            <KpiCard label="취향 이웃" value={neighborPairs} unit="쌍" note="마지막 계산 기준" />
            <div className={cell}>
                {week.items > 0 ? (
                    <Meter
                        label="이번 주 묶음 곡 중 판단한 곡"
                        value={week.judgedItems}
                        max={week.items}
                        valueText={shareText(week.judgedItems, week.items)}
                    />
                ) : (
                    <p className="flex flex-wrap items-baseline justify-between gap-x-3 text-sm">
                        <span className="text-mb-text">이번 주 묶음 곡 중 판단한 곡</span>
                        <span className="text-mb-text-2">이번 주 묶음이 아직 없습니다</span>
                    </p>
                )}
            </div>
            <CreatedBy data={data} className={cell} />
        </KpiGrid>
    )
}

export function DigKpiSkeleton() {
    return <Skeleton height={176} borderRadius={18} />
}

const FUNNEL_STEPS = [
    { key: 'received', label: '묶음 받음' },
    { key: 'opened', label: '열어 봄', note: '판단이 있으면 연 것으로 셉니다' },
    { key: 'judged', label: '1곡 이상 판단' },
    { key: 'saved', label: '1곡 이상 담음' },
    { key: 'rated', label: '1곡 이상 평가', note: '담은 묶음 중에서' },
]

export function WeeklyFunnelCard({ data, className = '' }) {
    const { funnel } = data
    const steps = FUNNEL_STEPS.map((step) => ({ ...step, value: funnel[step.key] }))
    const drop = biggestDrop(steps)
    return (
        <ChartCard
            title="주간 묶음 퍼널"
            meta={`${formatMonthDay(funnel.fromWeek)} 주부터 · 이번 주 진행 중`}
            note={drop && `${drop.label} 단계에서 가장 많이 빠집니다 (${formatCount(drop.of)}개 중 ${formatCount(drop.value)}개 통과)`}
            table={funnel.received > 0}
            className={className}
        >
            <Funnel title="주간 묶음 퍼널" steps={steps} noun="개" countLabel="묶음" emptyText="이 기간에 만든 묶음이 없습니다" />
        </ChartCard>
    )
}

const CREATED_BY = [
    { key: 'batch', label: '월요일 배치' },
    { key: 'open', label: '탭 열기' },
    { key: 'home', label: '홈 준비' },
]

// 지표 격자 안 반 칸. 퍼널과 같은 주들의 묶음을 만든 계기로 나눔
function CreatedBy({ data, className = '' }) {
    const parts = CREATED_BY.map((part, index) => ({ ...part, value: data.createdBy[part.key], tone: categoryTone(index) }))
    const total = parts.reduce((sum, part) => sum + part.value, 0)
    return (
        <div className={className}>
            <p className="flex flex-wrap items-baseline justify-between gap-x-3 text-sm">
                <span className="text-mb-text">묶음을 만든 때</span>
                <span className="tabular-nums text-mb-text-2">
                    {formatMonthDay(data.funnel.fromWeek)} 주부터{total > 0 && ` · ${formatCount(total)}개`}
                </span>
            </p>
            <SegmentBar title="묶음을 만든 때" parts={parts} noun="개" emptyText="이 기간에 만든 묶음이 없습니다" className="mt-2" />
            <p className="mt-1 text-sm text-mb-text-2">홈 준비는 나눠 세기 시작한 뒤부터 셉니다. 그 전 묶음은 탭 열기에 들어 있습니다</p>
        </div>
    )
}

const ACTION_SERIES = [
    { key: 'save', label: '담음' },
    { key: 'skip', label: '넘김' },
    { key: 'rate', label: '평가' },
]

export function ActionsCard({ data, className = '' }) {
    const series = ACTION_SERIES.map((item, index) => ({ ...item, tone: categoryTone(index), points: data.actions[item.key] }))
    const totals = Object.fromEntries(series.map((item) => [item.key, seriesStats(item.points).total]))
    const total = totals.save + totals.skip + totals.rate
    return (
        <ChartCard
            title="판단 구성"
            meta={total > 0 ? `${formatCount(total)}건` : null}
            note={total > 0 && `판단 중 넘김 ${shareText(totals.skip, total)}`}
            table={total > 0}
            className={className}
        >
            <StackedBars
                title="판단 구성"
                series={series}
                unit={data.unit}
                noun="건"
                periodLabel={`최근 ${data.range.days}일`}
                emptyText="이 기간에 판단이 없습니다"
                height={200}
            />
        </ChartCard>
    )
}

export function SourcesCard({ data, className = '' }) {
    const items = sourceItems(data.sources)
    return (
        <ChartCard
            title="출처별 담음률"
            meta={items.length > 0 ? '판단 많은 순' : null}
            note={items.length > 0 && `판단 ${PERCENT_FROM}건 전에는 담은 수/판단 수로 적습니다. 인원은 판단한 회원 수입니다`}
            table={false}
            className={className}
        >
            {items.length > 0
                ? <BarList items={items} ofNoun="건" />
                : <p className="py-6 text-center text-sm text-mb-text-2">이 기간에 출처가 남은 판단이 없습니다</p>}
        </ChartCard>
    )
}
