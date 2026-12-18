import { useEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { ChevronRight, OctagonAlert, TriangleAlert } from 'lucide-react'
import { Skeleton } from '../../ui'
import BarSeries from '../charts/BarSeries'
import ChartCard from '../charts/ChartCard'
import KpiCard, { KpiGrid } from '../charts/KpiCard'
import { shareText } from '../charts/chartFormat'
import { seriesAmount, seriesStats } from '../charts/timeSeries'
import { formatRelativeTime } from '../../../utils/formatRelativeTime'
import { JOB_LABELS, formatCount, formatMonthDay } from '../../../utils/adminStats'
import { CARD, ROW_LINK } from './overviewParts'

const roundOne = (value) => Math.round(value * 10) / 10

// 두 계열을 날짜별로 더함. 둘 다 기록 전이면 빈칸 유지
const addSeries = (a, b) => a.map((point, index) => {
    const other = b[index]?.value
    return { date: point.date, value: point.value == null && other == null ? null : (point.value ?? 0) + (other ?? 0) }
})

const sumOrNull = (a, b) => (a == null || b == null ? null : a + b)

// 할 일의 무게. 대기 신고는 호박, 연속 실패는 빨강 막대 + 아이콘, 실패는 글자도 빨강
const ATTENTION = {
    warn: { Icon: TriangleAlert, color: 'var(--mb-viz-warn)', text: 'text-mb-text' },
    danger: { Icon: OctagonAlert, color: 'var(--mb-viz-danger)', text: 'text-mb-danger' },
}

export function AttentionList({ attention, generatedAt }) {
    const base = new Date(generatedAt).getTime()
    const rows = []
    if (attention.pendingReportTargets > 0) {
        const oldest = attention.oldestPendingReportAt
        rows.push({
            key: 'reports',
            level: 'warn',
            to: '/admin/reports',
            text: `처리 대기 신고 ${formatCount(attention.pendingReportTargets)}건`,
            meta: oldest ? `가장 오래된 신고 ${formatRelativeTime(oldest, base)}` : null,
        })
    }
    attention.failingJobs.forEach((job) => {
        rows.push({
            key: `job-${job.job}`,
            level: 'danger',
            to: `/admin/jobs#${job.job}`,
            text: `${JOB_LABELS[job.job] ?? job.job} ${job.consecutiveFailures}회 연속 실패`,
            meta: null,
        })
    })

    if (rows.length === 0) {
        return <p className="text-body text-mb-text-2">지금 확인할 일이 없습니다</p>
    }

    return (
        <ul className={`mb-admin-attention divide-y divide-mb-border overflow-hidden ${CARD}`}>
            {rows.map((row) => {
                const { Icon, color, text } = ATTENTION[row.level]
                return (
                    <li key={row.key}>
                        <Link to={row.to} className={ROW_LINK}>
                            <span aria-hidden="true" className="h-5 w-[3px] shrink-0 rounded-full" style={{ background: color }} />
                            <Icon className="h-5 w-5 shrink-0" style={{ color }} aria-hidden="true" />
                            <span className="min-w-0 flex-1 text-body text-mb-text">
                                <span className={`font-semibold ${text}`}>{row.text}</span>
                                {row.meta && <span className="text-mb-text-2"> · {row.meta}</span>}
                            </span>
                            <ChevronRight className="h-5 w-5 shrink-0 text-mb-text-2" aria-hidden="true" />
                        </Link>
                    </li>
                )
            })}
        </ul>
    )
}

// KPI 6장. 리스트·들은 기록은 overview에 없어 추이 합계를 값으로 쓰고 이전 기간 비교는 없음
const KPI_METRICS = [
    {
        key: 'signups',
        label: '신규 가입',
        noun: '명',
        points: (series) => series.signups,
        kpi: (kpis) => kpis.signups,
        empty: '이 기간에 가입한 회원이 없습니다',
    },
    {
        key: 'visitors',
        label: '방문 회원',
        noun: '명',
        aggregate: 'average',
        points: (series) => series.visitors,
        kpi: (kpis) => kpis.visitors,
        note: ({ visitors }) => {
            if (visitors.dailyAverage == null) return null
            const average = `하루 평균 ${roundOne(visitors.dailyAverage)}명`
            return visitors.stickiness == null ? average : `${average} · 고착도 ${Math.round(visitors.stickiness * 100)}%`
        },
        empty: '이 기간에 방문한 회원이 없습니다',
    },
    {
        key: 'reviews',
        label: '평가·리뷰',
        noun: '개',
        points: (series) => series.reviews,
        kpi: (kpis) => kpis.reviews,
        note: ({ reviews }) => (reviews.value > 0 ? `한 줄 평 ${shareText(reviews.withText, reviews.value)}` : null),
        empty: '이 기간에 남긴 평가가 없습니다',
    },
    {
        key: 'talk',
        label: '글·댓글',
        noun: '개',
        points: (series) => addSeries(series.posts, series.comments),
        kpi: (kpis) => ({
            value: kpis.posts.value + kpis.comments.value,
            previous: sumOrNull(kpis.posts.previous, kpis.comments.previous),
        }),
        note: ({ posts, comments }) => `글 ${formatCount(posts.value)} · 댓글 ${formatCount(comments.value)}`,
        empty: '이 기간에 올라온 글과 댓글이 없습니다',
    },
    {
        key: 'lists',
        label: '리스트',
        noun: '개',
        points: (series) => series.lists,
        empty: '이 기간에 만든 리스트가 없습니다',
    },
    {
        key: 'listens',
        label: '들은 기록',
        noun: '개',
        points: (series) => series.listens,
        empty: '이 기간에 남긴 들은 기록이 없습니다',
    },
]

const TREND_PANEL_ID = 'admin-kpi-trend'

// 추이 카드 6장을 KPI 카드의 스파크라인으로 흡수. 카드를 누르면 그 지표 하나의 큰 추이를 바로 아래에 펼침(한 번에 하나)
export function KpiSection({ overview, trends }) {
    const [open, setOpen] = useState(null)
    const panelRef = useRef(null)
    const { kpis, range } = overview
    const days = range.days

    // 휴대폰에서 카드 묶음 아래로 펼쳐진 추이가 화면 밖이면 보이는 데까지만 내림.
    // 누름 직후 그리기 전에 부른 부드러운 스크롤은 브라우저가 버려서 다음 프레임에 부름
    useEffect(() => {
        const panel = panelRef.current
        if (!open || !panel) return undefined
        const frame = requestAnimationFrame(() => {
            if (panel.getBoundingClientRect().bottom <= window.innerHeight) return
            const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches
            panel.scrollIntoView?.({ block: 'nearest', behavior: reduce ? 'auto' : 'smooth' })
        })
        return () => cancelAnimationFrame(frame)
    }, [open])

    const cards = KPI_METRICS.map((metric) => {
        const points = trends ? metric.points(trends.series) : null
        const kpi = metric.kpi ? metric.kpi(kpis) : null
        const value = kpi ? kpi.value : points ? seriesStats(points).total : null
        return { ...metric, points, value, previous: kpi?.previous ?? null }
    })
    const opened = cards.find((card) => card.key === open)

    return (
        <div>
            <p className="text-sm text-mb-text-2">증감은 이전 {days}일 대비입니다. 카드를 누르면 추이를 펼칩니다.</p>
            <KpiGrid columns={6} className="mt-2">
                {cards.map((card) => (
                    <KpiCard
                        key={card.key}
                        label={card.label}
                        value={card.value}
                        previous={card.previous}
                        unit={card.noun}
                        compareLabel={`이전 ${days}일`}
                        goodWhen="up"
                        note={card.note?.(kpis)}
                        trend={card.points?.map((point) => point.value)}
                        onSelect={() => setOpen((current) => (current === card.key ? null : card.key))}
                        selected={open === card.key}
                        controls={TREND_PANEL_ID}
                    />
                ))}
            </KpiGrid>
            <div id={TREND_PANEL_ID} ref={panelRef}>
                {opened && (
                    <ChartCard
                        title={`${opened.label} 추이`}
                        meta={opened.points && seriesAmount({ points: opened.points, unit: trends.unit, noun: opened.noun, aggregate: opened.aggregate })}
                        note={opened.key === 'visitors' && trends?.visitsSince && opened.points.some((point) => point.value == null)
                            ? `${formatMonthDay(trends.visitsSince)}부터 기록`
                            : null}
                        table={Boolean(opened.points) && seriesStats(opened.points).max > 0}
                        className="mt-3"
                    >
                        {opened.points
                            ? (
                                <BarSeries
                                    heading={false}
                                    height={160}
                                    title={opened.label}
                                    points={opened.points}
                                    unit={trends.unit}
                                    noun={opened.noun}
                                    periodLabel={`최근 ${trends.range.days}일`}
                                    aggregate={opened.aggregate}
                                    emptyText={opened.key === 'visitors' && !trends.visitsSince ? '아직 방문 기록이 없습니다' : opened.empty}
                                />
                            )
                            : <Skeleton height={220} borderRadius={4} />}
                    </ChartCard>
                )}
            </div>
        </div>
    )
}

export function KpiSkeleton() {
    return (
        <div aria-busy="true">
            <Skeleton width={260} />
            <div className="mb-admin-kpis mt-2 grid grid-cols-2 gap-px overflow-hidden md:grid-cols-3 xl:grid-cols-6">
                {KPI_METRICS.map((metric) => (
                    <div key={metric.key} className="bg-[var(--mb-fill)] px-4 py-4 md:px-5">
                        <Skeleton width={64} />
                        <Skeleton width={56} height={26} className="mt-1" />
                        <Skeleton height={28} className="mt-3" />
                    </div>
                ))}
            </div>
        </div>
    )
}

export function AttentionSkeleton() {
    return <Skeleton height={48} borderRadius={8} />
}
