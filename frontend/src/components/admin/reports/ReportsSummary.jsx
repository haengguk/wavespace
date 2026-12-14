import { useEffect, useId, useState } from 'react'
import { ChevronDown } from 'lucide-react'
import { adminStatsUrl } from '../../../api/admin'
import { subscribeReportsChanged } from '../../../hooks/useAdminPendingCount'
import { useRetainedData } from '../../../hooks/useRetainedData'
import { DEFAULT_RANGE, RANGE_OPTIONS, formatCount, formatMonthDayTime } from '../../../utils/adminStats'
import { SegmentedControl, Skeleton } from '../../ui'
import ChartCard from '../charts/ChartCard'
import KpiCard, { KpiGrid } from '../charts/KpiCard'
import Meter from '../charts/Meter'
import StackedBars from '../charts/StackedBars'
import Waterfall from '../charts/Waterfall'
import { PERCENT_FROM, shareText } from '../charts/chartFormat'
import { seriesStats } from '../charts/timeSeries'
import { categoryTone } from '../charts/vizColors'
import { Kept, SectionError } from '../overview/OverviewSections'
import { REASON_LABEL, durationParts } from '../reportLabels'

const OPEN_KEY = 'wavespace_admin_reports_summary'
const TARGET_RATIO = 0.9

// 저장한 선택이 없으면 넓은 화면에서만 펼침. 휴대폰은 주로 신고 처리만 하므로 목록이 먼저
function initialOpen() {
    try {
        const saved = localStorage.getItem(OPEN_KEY)
        if (saved) return saved === 'open'
    } catch {
        // 저장소를 못 쓰면 화면 폭으로만 판단
    }
    return window.matchMedia?.('(min-width: 768px)')?.matches ?? true
}

function saveOpen(open) {
    try {
        localStorage.setItem(OPEN_KEY, open ? 'open' : 'closed')
    } catch {
        // 저장하지 못해도 이번 방문에서는 고른 상태 유지
    }
}

const minutesBetween = (from, to) => (new Date(to).getTime() - new Date(from).getTime()) / 60_000

function SummaryKpis({ data }) {
    const median = durationParts(data.medianHandlingMinutes)
    const waiting = durationParts(data.oldestPendingAt ? minutesBetween(data.oldestPendingAt, data.generatedAt) : null)
    const within = data.handledWithinDay
    // 처리 10번 전에는 비율 대신 n/N만 보이고 목표 판정도 하지 않음
    const below = within.of >= PERCENT_FROM && within.count / within.of < TARGET_RATIO
    return (
        <KpiGrid>
            <KpiCard
                label="처리 대기 대상"
                value={data.pendingTargets}
                unit="개"
                note={data.queue.end > 0 ? `신고 ${formatCount(data.queue.end)}건` : '대기 중인 신고 없음'}
            />
            <KpiCard
                label="접수"
                value={data.received.value}
                previous={data.received.previous}
                unit="건"
                compareLabel={`이전 ${data.range.days}일`}
            />
            <KpiCard
                label="처리 시간 중앙값"
                value={median.value}
                unit={median.unit}
                note={data.handledTargets > 0 ? `처리 ${formatCount(data.handledTargets)}번 기준` : '이 기간에 처리한 신고 없음'}
            />
            <KpiCard
                label="가장 오래 기다린 신고"
                value={waiting.value}
                unit={waiting.unit}
                note={data.oldestPendingAt ? `${formatMonthDayTime(data.oldestPendingAt)} 접수` : '대기 중인 신고 없음'}
            />
            <div className="col-span-2 bg-[var(--mb-fill)] px-4 py-4 md:col-span-4 md:px-5">
                {within.of > 0 ? (
                    <Meter
                        label="첫 신고부터 24시간 안에 처리"
                        value={within.count}
                        max={within.of}
                        valueText={shareText(within.count, within.of)}
                        status={below ? 'warn' : 'ok'}
                        statusText={below ? '목표 아래' : null}
                        target={{ value: within.of * TARGET_RATIO, label: '목표', text: '90%' }}
                    />
                ) : (
                    <p className="flex flex-wrap items-baseline justify-between gap-x-3 text-sm">
                        <span className="text-mb-text">첫 신고부터 24시간 안에 처리</span>
                        <span className="text-mb-text-2">이 기간에 처리한 신고 없음</span>
                    </p>
                )}
            </div>
        </KpiGrid>
    )
}

function QueueCard({ queue }) {
    const moved = Object.values(queue).some((value) => value > 0)
    return (
        <ChartCard title="대기열 변화" meta="신고 건 기준" table={moved}>
            <Waterfall
                title="신고 대기열 변화"
                noun="건"
                steps={[
                    { key: 'start', label: '기간 초', value: queue.start, kind: 'total' },
                    { key: 'received', label: '접수', value: queue.received, kind: 'delta' },
                    { key: 'hidden', label: '숨김', value: -queue.hidden, kind: 'delta' },
                    { key: 'dismissed', label: '기각', value: -queue.dismissed, kind: 'delta' },
                    { key: 'end', label: '지금', value: queue.end, kind: 'total' },
                ]}
            />
        </ChartCard>
    )
}

// 범주 색은 사유를 따라감. 서버가 주는 순서(많이 들어오는 사유부터)가 고정이라 기간이 바뀌어도 같은 색
function ReasonsCard({ data }) {
    const series = data.reasons.map((item, index) => ({
        key: item.reason,
        label: REASON_LABEL[item.reason] ?? item.reason,
        tone: categoryTone(index),
        points: item.points,
    }))
    const totals = series.map((item) => ({ label: item.label, total: seriesStats(item.points).total }))
    const total = totals.reduce((sum, item) => sum + item.total, 0)
    const top = totals.reduce((best, item) => (item.total > (best?.total ?? 0) ? item : best), null)
    return (
        <ChartCard
            title="사유별 접수"
            meta={total > 0 ? `${formatCount(total)}건` : null}
            note={top ? `가장 많은 사유는 ${top.label} (${formatCount(top.total)}건)` : null}
            table={total > 0}
        >
            <StackedBars
                title="사유별 신고 접수"
                series={series}
                unit={data.unit}
                noun="건"
                periodLabel={`최근 ${data.range.days}일`}
                emptyText="이 기간에 들어온 신고가 없습니다"
            />
        </ChartCard>
    )
}

function SummarySkeleton() {
    return (
        <div aria-busy="true">
            <Skeleton height={112} borderRadius={18} />
            <div className="mt-3 grid gap-3 md:grid-cols-2">
                <Skeleton height={220} borderRadius={18} />
                <Skeleton height={220} borderRadius={18} />
            </div>
        </div>
    )
}

function SummaryBody({ range }) {
    const result = useRetainedData(adminStatsUrl('reports', { range }), 'Failed to fetch report stats')
    const { retry } = result
    // 숨김·기각 직후 대기열과 처리율이 바로 바뀌도록 다시 불러옴
    useEffect(() => subscribeReportsChanged(retry), [retry])

    if (result.error) return <SectionError message="신고 요약을 불러오지 못했습니다." onRetry={retry} />
    if (!result.data) return <SummarySkeleton />
    const data = result.data
    return (
        <Kept busy={result.busy}>
            <SummaryKpis data={data} />
            <div className="mt-3 grid gap-3 md:grid-cols-2">
                <QueueCard queue={data.queue} />
                <ReasonsCard data={data} />
            </div>
        </Kept>
    )
}

// 신고 목록 위 접히는 요약. 처음 펼칠 때 불러오고, 접어도 받은 값은 남겨 다시 펼칠 때 비지 않게 함
export default function ReportsSummary({ className = '' }) {
    const headingId = useId()
    const panelId = useId()
    const [open, setOpen] = useState(initialOpen)
    const [opened, setOpened] = useState(open)
    const [range, setRange] = useState(DEFAULT_RANGE)
    if (open && !opened) setOpened(true)

    const toggle = () => {
        setOpen(!open)
        saveOpen(!open)
    }

    return (
        <section aria-labelledby={headingId} className={className}>
            <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
                <h2 id={headingId} className="text-lead font-semibold text-mb-text">
                    <button
                        type="button"
                        aria-expanded={open}
                        aria-controls={panelId}
                        onClick={toggle}
                        className="-mx-2 inline-flex min-h-11 items-center gap-1 rounded-md px-2 transition-colors hover:bg-mb-surface-2"
                    >
                        요약
                        <ChevronDown
                            className="mb-chevron-flip h-5 w-5 text-mb-text-2"
                            data-flipped={open ? '' : undefined}
                            aria-hidden="true"
                        />
                    </button>
                </h2>
                {open && (
                    <SegmentedControl
                        label="요약 기간"
                        items={RANGE_OPTIONS}
                        value={range}
                        onChange={setRange}
                        className="w-full sm:w-auto"
                    />
                )}
            </div>
            <div id={panelId} className="mb-reveal" data-open={open || undefined} inert={!open}>
                <div className="min-h-0 overflow-hidden">
                    <div className="pt-3">{opened && <SummaryBody range={range} />}</div>
                </div>
            </div>
        </section>
    )
}
