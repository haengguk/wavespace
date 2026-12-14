import { useEffect, useRef, useState } from 'react'
import { ChevronLeft, ChevronRight } from 'lucide-react'
import { fetchReportGroups } from '../api/admin'
import ReportGroupRow from '../components/admin/ReportGroupRow'
import ReportsSummary from '../components/admin/reports/ReportsSummary'
import { Button, EmptyState, ErrorNotice, RollingNumber, Skeleton, Tabs, tabPanelProps } from '../components/ui'
import { useToast } from '../context/toastState'
import useDocumentTitle from '../hooks/useDocumentTitle'
import { announceReportsChanged } from '../hooks/useAdminPendingCount'
import { logError } from '../utils/logError'

const PAGE_SIZE = 20
const TABS_ID = 'admin-reports'
const PANEL = 'divide-y divide-mb-border overflow-hidden mb-tile'
// .mb-exit 전환 길이(--mb-dur-4)와 같은 값
const EXIT_MS = 250

const TAB_ITEMS = [
    { key: 'RECEIVED', label: '접수' },
    { key: 'HANDLED', label: '처리됨' },
]

const EMPTY = {
    RECEIVED: { title: '처리할 신고가 없습니다', description: '새 신고가 들어오면 가장 오래된 것부터 여기에 모입니다.' },
    HANDLED: { title: '아직 처리한 신고가 없습니다', description: '숨기거나 기각한 신고가 처리 시각 순으로 남습니다.' },
}

const keyOf = (group) => `${group.targetType}-${group.targetId}-${group.handling?.handledAt ?? ''}`

const prefersReducedMotion = () => window.matchMedia?.('(prefers-reduced-motion: reduce)').matches

function RowsSkeleton() {
    return (
        <div className={PANEL} aria-busy="true">
            {Array.from({ length: 4 }, (_, index) => (
                <div key={index} className="px-4 py-4 md:px-5">
                    <Skeleton width={160} />
                    <Skeleton count={2} className="mt-1" />
                    <Skeleton width={220} className="mt-2" />
                </div>
            ))}
        </div>
    )
}

function toastMessage(action, result) {
    const count = result?.handledReports ?? 0
    const base = action === 'HIDE' ? `숨기고 신고 ${count}건을 처리했습니다` : `신고 ${count}건을 기각했습니다`
    return result?.authorSuspendedUntil ? `${base}. 작성자를 정지했습니다.` : `${base}.`
}

export default function AdminReportsPage() {
    useDocumentTitle('신고 관리')
    const toast = useToast()
    const [tab, setTab] = useState('RECEIVED')
    const [page, setPage] = useState(0)
    const [reloadKey, setReloadKey] = useState(0)
    // key는 응답이 어느 요청(탭·페이지·재시도)의 것인지. 현재 요청과 다르면 불러오는 중으로 봄
    const [result, setResult] = useState({ key: null, status: 'loading', items: [], total: 0, totalPages: 0 })
    const [expanded, setExpanded] = useState(null)
    const [leaving, setLeaving] = useState(() => new Set())
    // 상대 시각의 기준. 목록을 받은 시점으로 맞춤
    const [now, setNow] = useState(() => Date.now())
    const listTopRef = useRef(null)
    const headingRef = useRef(null)
    // 접힘 전환이 끝난 시점의 최신 목록·페이지·타이머를 안전하게 읽기 위한 사본
    const resultRef = useRef(result)
    const pageRef = useRef(page)
    const requestKeyRef = useRef(null)
    const removalTimersRef = useRef(new Set())

    const requestKey = `${tab}:${page}:${reloadKey}`
    const status = result.key === requestKey ? result.status : 'loading'

    useEffect(() => {
        resultRef.current = result
        pageRef.current = page
        requestKeyRef.current = requestKey
    }, [result, page, requestKey])

    useEffect(() => {
        const timers = removalTimersRef.current
        return () => {
            timers.forEach((timerId) => window.clearTimeout(timerId))
            timers.clear()
        }
    }, [])

    useEffect(() => {
        let active = true
        fetchReportGroups(tab, page, PAGE_SIZE)
            .then((data) => {
                if (!active) return
                setNow(Date.now())
                setResult({
                    key: requestKey,
                    status: 'ready',
                    items: data.items,
                    total: data.totalElements,
                    totalPages: data.totalPages,
                })
            })
            .catch((error) => {
                logError('Failed to fetch report groups', error)
                if (active) setResult((previous) => ({ ...previous, key: requestKey, status: 'error' }))
            })
        return () => { active = false }
    }, [tab, page, requestKey])

    const changeTab = (next) => {
        setTab(next)
        setPage(0)
        setExpanded(null)
    }

    const changePage = (next) => {
        setPage(next)
        setExpanded(null)
        listTopRef.current?.scrollIntoView({ block: 'start' })
    }

    // 처리된 행은 접혀 빠진 뒤 목록에서 제거. 페이지가 비면 앞 페이지나 같은 페이지를 다시 받음
    const removeGroup = (key) => {
        const expectedKey = requestKeyRef.current
        setLeaving((previous) => new Set(previous).add(key))
        const timerId = window.setTimeout(() => {
            removalTimersRef.current.delete(timerId)
            setLeaving((previous) => {
                const next = new Set(previous)
                next.delete(key)
                return next
            })
            if (requestKeyRef.current !== expectedKey) return
            const current = resultRef.current
            const items = current.items.filter((group) => keyOf(group) !== key)
            const total = Math.max(current.total - 1, 0)
            setResult({ ...current, items, total, totalPages: Math.ceil(total / PAGE_SIZE) })
            if (items.length === 0 && total > 0) {
                if (pageRef.current > 0) setPage(pageRef.current - 1)
                else setReloadKey((value) => value + 1)
            }
        }, prefersReducedMotion() ? 0 : EXIT_MS)
        removalTimersRef.current.add(timerId)
    }

    // 처리한 행 대신 초점을 받을 곳. 아래 행, 없으면 위 행, 둘 다 없으면 제목
    const focusAfterRemoval = (key) => {
        const keys = resultRef.current.items.map(keyOf).filter((other) => other === key || !leaving.has(other))
        const index = keys.indexOf(key)
        const targetKey = keys[index + 1] ?? keys[index - 1]
        // 확인 대화상자가 닫힌 뒤에 옮겨야 대화상자의 초점 복원에 덮이지 않음
        window.requestAnimationFrame(() => {
            const target = targetKey
                ? listTopRef.current?.querySelector(`[data-row-key="${CSS.escape(targetKey)}"]`)
                : headingRef.current
            target?.focus()
        })
    }

    const handleHandled = (group) => (action, actionResult) => {
        const key = keyOf(group)
        setExpanded(null)
        focusAfterRemoval(key)
        removeGroup(key)
        announceReportsChanged()
        toast(toastMessage(action, actionResult))
    }

    const empty = EMPTY[tab]
    const ready = status === 'ready'

    return (
        <div className="pt-6">
            <div className="flex flex-wrap items-end justify-between gap-x-4 gap-y-1">
                <h1 ref={headingRef} tabIndex={-1} className="text-headline font-bold leading-tight text-mb-text sm:text-display">신고 관리</h1>
                {tab === 'RECEIVED' && ready && (
                    <p className="pb-1 text-body text-mb-text-2">
                        처리 대기 <span className="font-semibold text-mb-text"><RollingNumber value={result.total} /></span>건
                    </p>
                )}
            </div>

            <ReportsSummary className="mt-6" />

            <Tabs
                items={TAB_ITEMS}
                value={tab}
                onChange={changeTab}
                label="신고 목록 구분"
                idBase={TABS_ID}
                className="mt-8"
            />

            <section {...tabPanelProps(TABS_ID, tab)} ref={listTopRef} className="mt-4 scroll-mt-20">
                {status === 'loading' && <RowsSkeleton />}
                {status === 'error' && (
                    <div className="flex items-center gap-2">
                        <ErrorNotice>신고 목록을 불러오지 못했습니다.</ErrorNotice>
                        <Button variant="ghost" className="px-3" onClick={() => setReloadKey((key) => key + 1)}>다시 시도</Button>
                    </div>
                )}
                {ready && result.items.length === 0 && <EmptyState title={empty.title} description={empty.description} />}
                {ready && result.items.length > 0 && (
                    <ul className={PANEL}>
                        {result.items.map((group) => {
                            const key = keyOf(group)
                            return (
                                <ReportGroupRow
                                    key={key}
                                    group={group}
                                    rowKey={key}
                                    now={now}
                                    expanded={expanded === key}
                                    leaving={leaving.has(key)}
                                    onToggle={() => setExpanded((current) => (current === key ? null : key))}
                                    onHandled={handleHandled(group)}
                                />
                            )
                        })}
                    </ul>
                )}

                {ready && result.totalPages > 1 && (
                    <nav aria-label="페이지" className="mt-4 flex items-center justify-center gap-3">
                        <Button variant="secondary" disabled={page === 0} onClick={() => changePage(page - 1)}>
                            <ChevronLeft className="h-4 w-4" aria-hidden="true" /> 이전
                        </Button>
                        <span className="text-body text-mb-text-2">
                            <span className="font-semibold text-mb-text">{page + 1}</span> / {result.totalPages}
                        </span>
                        <Button variant="secondary" disabled={page + 1 >= result.totalPages} onClick={() => changePage(page + 1)}>
                            다음 <ChevronRight className="h-4 w-4" aria-hidden="true" />
                        </Button>
                    </nav>
                )}
            </section>
        </div>
    )
}
