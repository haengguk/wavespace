import { useEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { ChevronRight } from 'lucide-react'
import { Avatar, Button, ErrorNotice, RatingHistogram, Skeleton } from '../../ui'
import BarSeries from '../charts/BarSeries'
import BarList from '../charts/BarList'
import ChartCard from '../charts/ChartCard'
import CohortTable from '../charts/CohortTable'
import Donut from '../charts/Donut'
import KpiCard, { KpiGrid } from '../charts/KpiCard'
import SegmentBar from '../charts/SegmentBar'
import StackedBars from '../charts/StackedBars'
import Waterfall from '../charts/Waterfall'
import { shareText } from '../charts/chartFormat'
import { seriesAmount, seriesStats } from '../charts/timeSeries'
import { categoryTone } from '../charts/vizColors'
import { formatRelativeTime } from '../../../utils/formatRelativeTime'
import {
    JOB_LABELS,
    REVIEW_TARGET_LABELS,
    SIGNUP_METHOD_LABELS,
    formatCount,
    formatMonthDay,
} from '../../../utils/adminStats'

const CARD = 'mb-tile'
const ROW_LINK = 'flex min-h-12 items-center gap-3 px-4 py-3 transition-colors hover:bg-mb-surface-2 focus-visible:outline-offset-[-2px] md:px-5'

export function SectionTitle({ id, children }) {
    return <h2 id={id} className="text-xl font-semibold text-mb-text">{children}</h2>
}

export function SectionError({ message, onRetry }) {
    return (
        <div className="flex flex-wrap items-center gap-2">
            <ErrorNotice>{message}</ErrorNotice>
            <Button variant="ghost" className="px-3" onClick={onRetry}>다시 시도</Button>
        </div>
    )
}

// 기간을 바꾸는 동안 이전 값은 자리를 지킨 채 흐려짐(.mb-results, /concerts와 같은 규칙)
export function Kept({ busy, className = '', children }) {
    return <div className={`mb-results ${className}`} aria-busy={busy}>{children}</div>
}

export function AttentionList({ attention, generatedAt }) {
    const base = new Date(generatedAt).getTime()
    const rows = []
    if (attention.pendingReportTargets > 0) {
        const oldest = attention.oldestPendingReportAt
        rows.push({
            key: 'reports',
            to: '/admin/reports',
            text: `처리 대기 신고 ${formatCount(attention.pendingReportTargets)}건`,
            meta: oldest ? `가장 오래된 신고 ${formatRelativeTime(oldest, base)}` : null,
        })
    }
    attention.failingJobs.forEach((job) => {
        rows.push({
            key: `job-${job.job}`,
            to: `/admin/jobs#${job.job}`,
            text: `${JOB_LABELS[job.job] ?? job.job} ${job.consecutiveFailures}회 연속 실패`,
            meta: null,
        })
    })

    if (rows.length === 0) {
        return <p className="text-body text-mb-text-2">지금 확인할 일이 없습니다</p>
    }

    return (
        <ul className={`divide-y divide-mb-border overflow-hidden ${CARD}`}>
            {rows.map((row) => (
                <li key={row.key}>
                    <Link to={row.to} className={ROW_LINK}>
                        <span className="min-w-0 flex-1 text-body text-mb-text">
                            <span className="font-semibold">{row.text}</span>
                            {row.meta && <span className="text-mb-text-2"> · {row.meta}</span>}
                        </span>
                        <ChevronRight className="h-5 w-5 shrink-0 text-mb-text-2" aria-hidden="true" />
                    </Link>
                </li>
            ))}
        </ul>
    )
}

const sumOrNull = (a, b) => (a == null || b == null ? null : a + b)

// 두 계열을 날짜별로 더함. 둘 다 기록 전이면 빈칸 유지
const addSeries = (a, b) => a.map((point, index) => {
    const other = b[index]?.value
    return { date: point.date, value: point.value == null && other == null ? null : (point.value ?? 0) + (other ?? 0) }
})

const roundOne = (value) => Math.round(value * 10) / 10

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
            <div className="mt-2 grid grid-cols-2 gap-0.5 overflow-hidden rounded-[18px] bg-mb-bg md:grid-cols-3 xl:grid-cols-6">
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

// 기간 초 = 지금 회원 − 이 기간 가입 + 이 기간 탈퇴(가입·탈퇴가 모두 기간 안인 회원은 양쪽에서 상쇄)
export function MemberFlowCard({ overview }) {
    const { members, kpis } = overview
    const signups = kpis.signups.value
    const start = members.total - signups + members.withdrawnInRange
    return (
        <ChartCard
            title="회원 수 변화"
            meta="이 기간"
            note={members.suspended > 0 ? `지금 회원에 정지 중 ${formatCount(members.suspended)}명 포함` : null}
        >
            <Waterfall
                title="회원 수 변화"
                noun="명"
                steps={[
                    { key: 'start', label: '기간 초', value: start, kind: 'total' },
                    { key: 'signups', label: '가입', value: signups, kind: 'delta' },
                    { key: 'withdrawn', label: '탈퇴', value: -members.withdrawnInRange, kind: 'delta' },
                    { key: 'now', label: '지금', value: members.total, kind: 'total' },
                ]}
            />
        </ChartCard>
    )
}

// 범주 색은 항목을 따라감. 순서는 고정이라 기간이 바뀌어도 같은 항목은 같은 색
const CONTENT_SERIES = [
    { key: 'reviews', label: '평가·리뷰' },
    { key: 'posts', label: '글' },
    { key: 'comments', label: '댓글' },
    { key: 'lists', label: '리스트' },
]

export function ContentFlowCard({ trends }) {
    const series = CONTENT_SERIES.map((item, index) => ({ ...item, tone: categoryTone(index), points: trends.series[item.key] }))
    const total = series.reduce((sum, item) => sum + seriesStats(item.points).total, 0)
    return (
        <ChartCard title="콘텐츠 생성" meta={total > 0 ? `${formatCount(total)}개` : null} table={total > 0}>
            <StackedBars
                title="콘텐츠 생성"
                series={series}
                unit={trends.unit}
                noun="개"
                periodLabel={`최근 ${trends.range.days}일`}
                emptyText="이 기간에 만든 콘텐츠가 없습니다"
            />
        </ChartCard>
    )
}

export function FlowSkeleton({ className = '' }) {
    return (
        <div className={`${CARD} p-4 md:p-5 ${className}`} aria-busy="true">
            <Skeleton width={96} />
            <Skeleton height={168} borderRadius={4} className="mt-3" />
        </div>
    )
}

const FIRST_ACTIONS = [
    { key: 'onboarded', label: '온보딩 완료' },
    { key: 'rated', label: '평가 1개 이상' },
    { key: 'followed', label: '팔로우 1명 이상' },
    { key: 'returnedWithinWeek', label: '7일 안 재방문' },
]

const SIGNUP_ORDER = ['PASSWORD', 'GOOGLE', 'NAVER', 'KAKAO']
const REVIEW_TARGET_ORDER = ['SONG', 'ALBUM', 'ARTIST']

// 응답에 없는 항목도 0으로 채워 색 자리를 고정
const fixedParts = (order, items, labels) => order.map((key, index) => ({
    key,
    label: labels[key] ?? key,
    value: items.find((item) => item.key === key)?.count ?? 0,
    tone: categoryTone(index),
}))

export function CompositionGrid({ engagement, genreLabels }) {
    const methods = fixedParts(SIGNUP_ORDER, engagement.signupMethods, SIGNUP_METHOD_LABELS)
    const targets = fixedParts(REVIEW_TARGET_ORDER, engagement.reviewTargets, REVIEW_TARGET_LABELS)
    const genres = engagement.preferredGenres.map((item) => ({ ...item, label: genreLabels[item.key] ?? item.key }))
    const distribution = engagement.ratingDistribution.map((item) => ({ rating: item.ratingHalf / 2, count: item.count }))
    const first = engagement.firstActions
    const actions = FIRST_ACTIONS.map((action) => ({ key: action.key, label: action.label, ...first[action.key] }))
    const rated = targets.reduce((sum, part) => sum + part.value, 0)
    const members = methods.reduce((sum, part) => sum + part.value, 0)

    return (
        <div className="grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-3">
            <ChartCard title="가입 경로" meta="전체 회원" table={members > 0}>
                <Donut title="가입 경로" parts={methods} noun="명" emptyText="회원이 없습니다" />
            </ChartCard>
            <ChartCard title="평점 분포" meta="이 기간" table={false}>
                <RatingHistogram distribution={distribution} unit="건" />
            </ChartCard>
            <ChartCard title="선호 장르 상위 8" meta="전체 회원" table={false}>
                <BarList items={genres} noun="명" emptyText="선호 장르를 고른 회원이 없습니다" />
            </ChartCard>
            {/* 막대 하나뿐인 짧은 카드라 높이가 비슷한 첫 행동 옆 줄에 둠 */}
            <ChartCard title="평가 대상" meta={rated > 0 ? `이 기간 ${formatCount(rated)}개` : '이 기간'} table={rated > 0}>
                <SegmentBar title="평가 대상" parts={targets} size="tall" noun="개" emptyText="이 기간에 남긴 평가가 없습니다" />
            </ChartCard>
            <ChartCard title="가입 회원의 첫 행동" meta={`이 기간 가입 ${formatCount(first.signups)}명`} table={false} className="md:col-span-2 xl:col-span-2">
                {first.signups === 0
                    ? <p className="py-6 text-center text-sm text-mb-text-2">이 기간에 가입한 회원이 없습니다</p>
                    : <BarList items={actions} />}
            </ChartCard>
        </div>
    )
}

export function CompositionSkeleton() {
    return (
        <div className="grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-3" aria-busy="true">
            {Array.from({ length: 3 }, (_, index) => (
                <div key={index} className={`${CARD} p-4 md:p-5`}>
                    <Skeleton width={96} />
                    <Skeleton count={3} height={14} className="mt-3" />
                </div>
            ))}
        </div>
    )
}

export function RetentionPanel({ retention }) {
    if (retention.cohorts.length === 0) {
        return <p className={`${CARD} px-4 py-8 text-center text-sm text-mb-text-2`}>아직 가입 주 기록이 없습니다</p>
    }
    // 기록 시작 전에 끝난 주가 실제로 있을 때만 빈칸 사유 안내
    const oldest = retention.cohorts.reduce((min, cohort) => (cohort.week < min ? cohort.week : min), retention.cohorts[0].week)
    const beforeRecords = retention.visitsSince != null && retention.visitsSince > oldest
    return (
        <div className={`${CARD} p-4 md:p-5`}>
            <CohortTable cohorts={retention.cohorts} />
            {beforeRecords && (
                <p className="mt-2 text-sm text-mb-text-2">방문 기록이 {formatMonthDay(retention.visitsSince)}부터 있어 그 전에 끝난 주는 비어 있습니다</p>
            )}
        </div>
    )
}

function PeopleList({ title, people, emptyText }) {
    return (
        <div className={`${CARD} overflow-hidden`}>
            <h3 className="px-4 pt-4 text-lead font-semibold text-mb-text md:px-5">{title}</h3>
            {people.length === 0
                ? <p className="px-4 pb-5 pt-3 text-sm text-mb-text-2 md:px-5">{emptyText}</p>
                : (
                    <ul className="mt-2 divide-y divide-mb-border">
                        {people.map((person) => (
                            <li key={person.id}>
                                <Link to={`/admin/users/${person.id}`} className={ROW_LINK}>
                                    <Avatar name={person.username} size={32} />
                                    <span className="min-w-0 flex-1">
                                        <span className="block truncate text-title font-semibold text-mb-text">{person.username}</span>
                                        <span className="block text-sm text-mb-text-2">{person.sub}</span>
                                    </span>
                                    <ChevronRight className="h-5 w-5 shrink-0 text-mb-text-2" aria-hidden="true" />
                                </Link>
                            </li>
                        ))}
                    </ul>
                )}
        </div>
    )
}

export function PeopleGrid({ engagement }) {
    const recent = engagement.recentSignups.map((person) => ({
        ...person,
        sub: `${formatMonthDay(person.createdAt)} 가입 · ${SIGNUP_METHOD_LABELS[person.signupMethod] ?? person.signupMethod}`,
    }))
    const active = engagement.activeMembers.map((person) => ({ ...person, sub: `활동 ${formatCount(person.activityCount)}건` }))
    return (
        <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
            <PeopleList title="최근 가입" people={recent} emptyText="아직 가입한 회원이 없습니다" />
            <PeopleList title="이 기간 활발한 회원" people={active} emptyText="이 기간에 활동한 회원이 없습니다" />
        </div>
    )
}
