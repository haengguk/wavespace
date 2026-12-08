import { Link } from 'react-router-dom'
import { ArrowDownRight, ArrowUpRight, ChevronRight } from 'lucide-react'
import { Avatar, Button, ErrorNotice, RatingHistogram, Skeleton, StatTriplet } from '../../ui'
import BarSeries from '../charts/BarSeries'
import BarList from '../charts/BarList'
import CohortTable from '../charts/CohortTable'
import { formatRelativeTime } from '../../../utils/formatRelativeTime'
import {
    JOB_LABELS,
    REVIEW_TARGET_LABELS,
    SIGNUP_METHOD_LABELS,
    formatCount,
    formatMonthDay,
} from '../../../utils/adminStats'

const CARD = 'rounded-lg border border-mb-border/80 bg-mb-surface'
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

function Panel({ title, meta, className = '', children }) {
    return (
        <div className={`${CARD} p-4 md:p-5 ${className}`}>
            <div className="mb-3 flex flex-wrap items-baseline justify-between gap-x-3">
                <h3 className="text-title font-semibold text-mb-text">{title}</h3>
                {meta && <p className="text-sm text-mb-text-2">{meta}</p>}
            </div>
            {children}
        </div>
    )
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

// 증감에 색을 쓰지 않음(코발트 하나, 빨강은 오류 전용). 방향은 화살표와 문장으로
function Comparison({ value, previous, days }) {
    if (previous == null) return null
    const diff = value - previous
    const Icon = diff > 0 ? ArrowUpRight : diff < 0 ? ArrowDownRight : null
    const change = diff === 0 ? '같음' : `${formatCount(Math.abs(diff))} ${diff > 0 ? '늘어남' : '줄어듦'}`
    return (
        <span className="inline-flex items-center gap-1 tabular-nums">
            {Icon && <Icon className="h-3.5 w-3.5" aria-hidden="true" />}
            이전 {days}일 {formatCount(previous)}
            <span className="sr-only">, {change}</span>
        </span>
    )
}

const sumOrNull = (a, b) => (a == null || b == null ? null : a + b)

export function KpiPanel({ overview }) {
    const { kpis, members, range } = overview
    const days = range.days
    const talk = kpis.posts.value + kpis.comments.value
    const talkPrevious = sumOrNull(kpis.posts.previous, kpis.comments.previous)
    const items = [
        { label: '신규 가입', value: kpis.signups.value, note: <Comparison value={kpis.signups.value} previous={kpis.signups.previous} days={days} /> },
        { label: '방문 회원', value: kpis.visitors.value, note: <Comparison value={kpis.visitors.value} previous={kpis.visitors.previous} days={days} /> },
        { label: '평가·리뷰', value: kpis.reviews.value, note: <Comparison value={kpis.reviews.value} previous={kpis.reviews.previous} days={days} /> },
        { label: '글·댓글', value: talk, note: <Comparison value={talk} previous={talkPrevious} days={days} /> },
    ]
    const memberLine = [
        `전체 회원 ${formatCount(members.total)}명`,
        `정지 ${formatCount(members.suspended)}명`,
        members.withdrawnInRange > 0 ? `이 기간 탈퇴 ${formatCount(members.withdrawnInRange)}명` : null,
    ].filter(Boolean).join(' · ')

    return (
        <div>
            <p className="text-sm tabular-nums text-mb-text-2">{memberLine}</p>
            <StatTriplet variant="panel" items={items} className="mt-2" />
        </div>
    )
}

export function OverviewSkeleton() {
    return (
        <div aria-busy="true">
            <Skeleton height={48} borderRadius={8} />
            <Skeleton width={180} className="mt-8" />
            <div className="mt-2 grid grid-cols-2 gap-px overflow-hidden rounded-lg border border-mb-border/80 bg-mb-border md:grid-cols-4">
                {Array.from({ length: 4 }, (_, index) => (
                    <div key={index} className="bg-mb-surface px-4 py-4 md:px-5">
                        <Skeleton width={48} height={26} />
                        <Skeleton width={72} className="mt-1" />
                        <Skeleton width={88} className="mt-1" />
                    </div>
                ))}
            </div>
        </div>
    )
}

const TRENDS = [
    { key: 'signups', title: '가입', noun: '명', empty: '이 기간에 가입한 회원이 없습니다' },
    { key: 'visitors', title: '방문 회원', noun: '명', empty: '이 기간에 방문한 회원이 없습니다', aggregate: 'average' },
    { key: 'reviews', title: '평가·리뷰', noun: '개', empty: '이 기간에 남긴 평가가 없습니다' },
    { key: 'posts', title: '글', noun: '개', empty: '이 기간에 올라온 글이 없습니다' },
    { key: 'comments', title: '댓글', noun: '개', empty: '이 기간에 달린 댓글이 없습니다' },
    { key: 'listens', title: '들은 기록', noun: '개', empty: '이 기간에 남긴 들은 기록이 없습니다' },
]

export function TrendGrid({ trends }) {
    const periodLabel = `최근 ${trends.range.days}일`
    return (
        <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
            {TRENDS.map((trend) => {
                const points = trends.series[trend.key]
                const visitors = trend.key === 'visitors'
                const hasGap = visitors && trends.visitsSince && points.some((point) => point.value == null)
                return (
                    <div key={trend.key} className={`${CARD} p-4 md:p-5`}>
                        <BarSeries
                            title={trend.title}
                            points={points}
                            unit={trends.unit}
                            noun={trend.noun}
                            periodLabel={periodLabel}
                            aggregate={trend.aggregate}
                            emptyText={visitors && !trends.visitsSince ? '아직 방문 기록이 없습니다' : trend.empty}
                            note={hasGap && <p className="mt-2 text-sm text-mb-text-2">{formatMonthDay(trends.visitsSince)}부터 기록</p>}
                        />
                    </div>
                )
            })}
        </div>
    )
}

export function TrendSkeleton() {
    return (
        <div className="grid grid-cols-1 gap-3 md:grid-cols-2" aria-busy="true">
            {TRENDS.map((trend) => (
                <div key={trend.key} className={`${CARD} p-4 md:p-5`}>
                    <Skeleton width={80} />
                    <Skeleton height={148} borderRadius={4} className="mt-2" />
                </div>
            ))}
        </div>
    )
}

const FIRST_ACTIONS = [
    { key: 'onboarded', label: '온보딩 완료' },
    { key: 'rated', label: '평가 1개 이상' },
    { key: 'followed', label: '팔로우 1명 이상' },
    { key: 'returnedWithinWeek', label: '7일 안 재방문' },
]

export function CompositionGrid({ engagement, genreLabels }) {
    const targets = engagement.reviewTargets.map((item) => ({ ...item, label: REVIEW_TARGET_LABELS[item.key] ?? item.key }))
    const methods = engagement.signupMethods.map((item) => ({ ...item, label: SIGNUP_METHOD_LABELS[item.key] ?? item.key }))
    const genres = engagement.preferredGenres.map((item) => ({ ...item, label: genreLabels[item.key] ?? item.key }))
    const distribution = engagement.ratingDistribution.map((item) => ({ rating: item.ratingHalf / 2, count: item.count }))
    const first = engagement.firstActions
    const actions = FIRST_ACTIONS.map((action) => ({ key: action.key, label: action.label, ...first[action.key] }))

    return (
        <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
            <Panel title="평가 대상" meta="이 기간">
                <BarList items={targets} noun="개" emptyText="이 기간에 남긴 평가가 없습니다" />
            </Panel>
            <Panel title="평점 분포" meta="이 기간">
                <RatingHistogram distribution={distribution} unit="건" />
            </Panel>
            <Panel title="가입 경로" meta="전체 회원">
                <BarList items={methods} noun="명" emptyText="회원이 없습니다" />
            </Panel>
            <Panel title="선호 장르 상위 8" meta="전체 회원">
                <BarList items={genres} noun="명" emptyText="선호 장르를 고른 회원이 없습니다" />
            </Panel>
            <Panel title="가입 회원의 첫 행동" meta={`이 기간 가입 ${formatCount(first.signups)}명`} className="md:col-span-2">
                {first.signups === 0
                    ? <p className="py-6 text-center text-sm text-mb-text-2">이 기간에 가입한 회원이 없습니다</p>
                    : <BarList items={actions} />}
            </Panel>
        </div>
    )
}

export function CompositionSkeleton() {
    return (
        <div className="grid grid-cols-1 gap-3 md:grid-cols-2" aria-busy="true">
            {Array.from({ length: 4 }, (_, index) => (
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
            <h3 className="px-4 pt-4 text-title font-semibold text-mb-text md:px-5">{title}</h3>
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
