import { useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { X } from 'lucide-react'
import { adminAuditUrl, fetchAuditPage } from '../api/admin'
import AuditRow from '../components/admin/AuditRow'
import { AUDIT_ACTION_OPTIONS, auditActionLabel } from '../components/admin/auditLabels'
import { Button, EmptyState, ErrorNotice, Select, Skeleton } from '../components/ui'
import { useRetainedData } from '../hooks/useRetainedData'
import useDocumentTitle from '../hooks/useDocumentTitle'
import { logError } from '../utils/logError'
import NotFoundPage from './NotFoundPage'

const PAGE_SIZE = 30
const WEEKDAYS = ['일요일', '월요일', '화요일', '수요일', '목요일', '금요일', '토요일']
const POSITIVE_ID = /^\d+$/

function readFilters(searchParams) {
    const action = searchParams.get('action') ?? ''
    const admin = searchParams.get('admin') ?? ''
    const subject = searchParams.get('subject') ?? ''
    return {
        action: AUDIT_ACTION_OPTIONS.some((option) => option.value === action) ? action : '',
        admin: POSITIVE_ID.test(admin) ? admin : '',
        subject: POSITIVE_ID.test(subject) ? subject : '',
    }
}

function writeFilters(filters) {
    return Object.fromEntries(Object.entries(filters).filter(([, value]) => value))
}

function apiParams(filters) {
    const params = { size: String(PAGE_SIZE) }
    if (filters.action) params.action = filters.action
    if (filters.admin) params.adminId = filters.admin
    if (filters.subject) params.subject = filters.subject
    return params
}

// "12월 3일 수요일". 기록 시각은 서버(KST) 날짜 그대로라 문자열에서 바로 읽음
function dayHeading(day) {
    const [year, month, date] = day.split('-').map(Number)
    const weekday = WEEKDAYS[new Date(Date.UTC(year, month - 1, date)).getUTCDay()]
    return `${month}월 ${date}일 ${weekday}`
}

function groupByDay(items) {
    const groups = []
    items.forEach((item) => {
        const day = String(item.createdAt).slice(0, 10)
        const last = groups[groups.length - 1]
        if (last && last.day === day) last.items.push(item)
        else groups.push({ day, items: [item] })
    })
    return groups
}

function AuditSkeleton() {
    return (
        <div aria-busy="true">
            <Skeleton width={140} />
            <div className="mt-2 overflow-hidden rounded-lg border border-mb-border/80 bg-mb-surface">
                {Array.from({ length: 5 }, (_, index) => (
                    <div key={index} className="flex gap-4 border-b border-mb-border px-4 py-3.5 last:border-b-0 md:px-5">
                        <Skeleton width={40} />
                        <div className="flex-1"><Skeleton width="70%" /><Skeleton width="40%" /></div>
                    </div>
                ))}
            </div>
        </div>
    )
}

export default function AdminAuditPage() {
    useDocumentTitle('관리 기록')
    const [searchParams, setSearchParams] = useSearchParams()
    const filters = readFilters(searchParams)
    const url = adminAuditUrl(apiParams(filters))
    const first = useRetainedData(url, 'Failed to fetch audit logs')
    // '더 보기'로 이어 받은 기록. 조건(url)이 바뀌면 버림
    const [more, setMore] = useState({ url: null, items: [], cursor: null, loading: false, error: false })

    if (first.forbidden) return <NotFoundPage />

    const data = first.data
    // 관리자 목록은 첫 페이지 응답에만 옴(기록을 남긴 관리자)
    const admins = data?.admins ?? []

    const extra = more.url === url ? more : { items: [], cursor: null, loading: false, error: false }
    const items = [...(data?.items ?? []), ...extra.items]
    const cursor = extra.items.length > 0 || extra.loading ? extra.cursor : data?.nextCursor ?? null
    const update = (patch) => setSearchParams(writeFilters({ ...filters, ...patch }), { replace: true })

    const loadMore = () => {
        const before = cursor
        setMore({ url, items: extra.items, cursor: before, loading: true, error: false })
        fetchAuditPage(`${url}&before=${before}`)
            .then((page) => setMore((prev) => (prev.url === url
                ? { url, items: [...prev.items, ...page.items], cursor: page.nextCursor, loading: false, error: false }
                : prev)))
            .catch((error) => {
                logError('Failed to fetch more audit logs', error)
                setMore((prev) => (prev.url === url ? { ...prev, loading: false, error: true } : prev))
            })
    }

    // 회원 필터 칩 이름. 기록이 하나도 없으면 번호로
    const subjectName = filters.subject
        ? items.find((item) => String(item.subjectUser?.id) === filters.subject)?.subjectUser?.username ?? `#${filters.subject}`
        : null
    const adminOptions = [{ value: '', label: '전체' }, ...admins.map((admin) => ({ value: String(admin.id), label: admin.username }))]
    const adminLabel = adminOptions.find((option) => option.value === filters.admin)?.label ?? '전체'
    const filtered = Boolean(filters.action || filters.admin || filters.subject)

    return (
        <div className="pt-6">
            <h1 className="text-headline font-bold leading-tight text-mb-text sm:text-display">관리 기록</h1>

            <div className="mt-6 flex flex-wrap items-center gap-x-3 gap-y-2">
                <Select
                    label="조치"
                    value={filters.action}
                    display={auditActionLabel(filters.action)}
                    options={AUDIT_ACTION_OPTIONS}
                    onChange={(action) => update({ action })}
                    className="-ml-1"
                />
                {/* 관리자가 둘 이상일 때만 누가 했는지로 거를 이유가 생김 */}
                {admins.length > 1 && (
                    <Select
                        label="관리자"
                        value={filters.admin}
                        display={adminLabel}
                        options={adminOptions}
                        onChange={(admin) => update({ admin })}
                    />
                )}
                {subjectName && (
                    <span className="inline-flex h-9 items-center gap-1 rounded-lg border border-mb-border/80 bg-mb-surface pl-3 text-sm text-mb-text">
                        <span>회원 <b className="font-semibold">{subjectName}</b>의 기록</span>
                        <button
                            type="button"
                            onClick={() => update({ subject: '' })}
                            aria-label={`회원 ${subjectName} 조건 지우기`}
                            className="relative flex h-9 w-9 items-center justify-center rounded-lg text-mb-text-2 hover:text-mb-text before:absolute before:-inset-1 before:content-[''] focus-visible:outline-offset-[-2px]"
                        >
                            <X className="h-4 w-4" aria-hidden="true" />
                        </button>
                    </span>
                )}
            </div>

            <div className="mt-6">
                {first.error && (
                    <div className="flex items-center gap-2">
                        <ErrorNotice>관리 기록을 불러오지 못했습니다.</ErrorNotice>
                        <Button variant="ghost" className="px-3" onClick={first.retry}>다시 시도</Button>
                    </div>
                )}
                {!data && !first.error && <AuditSkeleton />}
                {data && !first.error && items.length === 0 && (
                    <div className="mb-results" aria-busy={first.busy}>
                        <EmptyState
                            title={filtered ? '조건에 맞는 관리 기록이 없습니다' : '아직 남은 관리 기록이 없습니다'}
                            description={filtered ? undefined : '신고 처리·정지·로그아웃을 하면 여기에 시간 순으로 쌓입니다.'}
                            actionLabel={filtered ? '조건 지우기' : undefined}
                            onAction={filtered ? () => setSearchParams({}, { replace: true }) : undefined}
                        />
                    </div>
                )}
                {data && !first.error && items.length > 0 && (
                    <div className="mb-results space-y-6" aria-busy={first.busy}>
                        {groupByDay(items).map((group) => (
                            <section key={group.day} aria-labelledby={`audit-${group.day}`}>
                                <h2 id={`audit-${group.day}`} className="text-title font-semibold text-mb-text">{dayHeading(group.day)}</h2>
                                <ul className="mt-2 divide-y divide-mb-border overflow-hidden rounded-lg border border-mb-border/80 bg-mb-surface">
                                    {group.items.map((item) => <AuditRow key={item.id} item={item} />)}
                                </ul>
                            </section>
                        ))}
                        {extra.error && <ErrorNotice>기록을 더 불러오지 못했습니다. 다시 눌러 주세요.</ErrorNotice>}
                        {cursor != null && (
                            <div className="flex justify-center">
                                <Button variant="secondary" loading={extra.loading} onClick={loadMore}>
                                    {extra.loading ? '불러오는 중' : '더 보기'}
                                </Button>
                            </div>
                        )}
                    </div>
                )}
            </div>
        </div>
    )
}
