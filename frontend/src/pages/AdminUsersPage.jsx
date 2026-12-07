import { useEffect, useRef, useState } from 'react'
import { Link, useLocation, useSearchParams } from 'react-router-dom'
import { Search } from 'lucide-react'
import { adminUsersUrl } from '../api/admin'
import { UserStatusBadges, WithdrawnAvatar } from '../components/admin/AdminBadge'
import {
    USER_SORT_OPTIONS,
    USER_STATUS_OPTIONS,
    formatShortDate,
    formatVisitDay,
    localToday,
} from '../components/admin/userLabels'
import { Avatar, Button, EmptyState, ErrorNotice, Pagination, SegmentedControl, Select, Skeleton } from '../components/ui'
import { useRetainedData } from '../hooks/useRetainedData'
import useDocumentTitle from '../hooks/useDocumentTitle'
import { formatCount } from '../utils/adminStats'
import NotFoundPage from './NotFoundPage'

const PAGE_SIZE = 20
// 이메일 전체(최대 254자)로도 찾을 수 있어 입력 길이를 이메일 한도에 맞춤
const MAX_QUERY = 254
const DEFAULTS = { q: '', status: 'ALL', sort: 'RECENT', page: 1 }
// 데스크톱 열: 회원 | 가입일 | 최근 방문 | 평가 | 글 | 받은 신고
const COLUMNS = 'md:grid md:grid-cols-[minmax(0,1fr)_5.5rem_5.5rem_3.5rem_3.5rem_4.5rem] md:items-center md:gap-4'

function readFilters(searchParams) {
    const status = searchParams.get('status')
    const sort = searchParams.get('sort')
    const page = Number(searchParams.get('page'))
    return {
        q: (searchParams.get('q') || '').trim().slice(0, MAX_QUERY),
        status: USER_STATUS_OPTIONS.some((option) => option.key === status) ? status : DEFAULTS.status,
        sort: USER_SORT_OPTIONS.some((option) => option.value === sort) ? sort : DEFAULTS.sort,
        page: Number.isInteger(page) && page > 1 ? page : 1,
    }
}

// 기본값은 주소에서 빼서 '/admin/users'가 첫 화면 그대로 남음
function writeFilters(filters) {
    const params = {}
    if (filters.q) params.q = filters.q
    if (filters.status !== DEFAULTS.status) params.status = filters.status
    if (filters.sort !== DEFAULTS.sort) params.sort = filters.sort
    if (filters.page > 1) params.page = String(filters.page)
    return params
}

function apiParams(filters) {
    const params = { status: filters.status, sort: filters.sort, page: String(filters.page - 1), size: String(PAGE_SIZE) }
    if (filters.q) params.q = filters.q
    return params
}

// 입력을 멈춘 뒤 주소에 반영(공개 회원 목록과 같은 방식). 주소가 다른 곳에서 바뀌면 입력칸도 따라감
function UserSearch({ value, onChange }) {
    const [input, setInput] = useState(value)
    const [syncedValue, setSyncedValue] = useState(value)
    const timerRef = useRef(null)

    if (value !== syncedValue) {
        setSyncedValue(value)
        setInput(value)
    }

    useEffect(() => () => clearTimeout(timerRef.current), [])

    return (
        <form
            role="search"
            aria-label="회원 검색"
            onSubmit={(event) => {
                event.preventDefault()
                clearTimeout(timerRef.current)
                onChange(input.trim())
            }}
            className="relative min-w-0 flex-1"
        >
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-mb-text-2" aria-hidden="true" />
            <input
                type="search"
                value={input}
                maxLength={MAX_QUERY}
                onChange={(event) => {
                    const next = event.target.value
                    setInput(next)
                    clearTimeout(timerRef.current)
                    timerRef.current = setTimeout(() => onChange(next.trim()), 400)
                }}
                placeholder="아이디, 회원 번호, 이메일 전체"
                aria-label="아이디, 회원 번호, 이메일 전체로 회원 검색"
                autoComplete="off"
                spellCheck={false}
                className="h-11 w-full rounded-lg bg-mb-surface pl-9 pr-3 text-base text-mb-text placeholder:text-mb-text-2 md:text-body"
            />
        </form>
    )
}

function NumberCell({ label, value }) {
    return (
        <span className="hidden text-right text-body tabular-nums text-mb-text md:block">
            <span className="sr-only">{label} </span>{formatCount(value)}
        </span>
    )
}

function UserRow({ user, today, listSearch }) {
    const thisYear = Number(today.slice(0, 4))
    const joined = formatShortDate(user.createdAt, thisYear)
    const visited = formatVisitDay(user.lastVisitDate, today)
    const withdrawn = user.status === 'WITHDRAWN'
    return (
        <li>
            <Link
                to={`/admin/users/${user.id}`}
                state={{ listSearch }}
                className={`block px-4 py-3 transition-colors hover:bg-mb-surface-2 focus-visible:outline-offset-[-2px] md:px-5 ${COLUMNS}`}
            >
                <span className="flex min-w-0 items-center gap-3">
                    {withdrawn ? <WithdrawnAvatar size={32} /> : <Avatar name={user.username} size={32} />}
                    <span className="min-w-0">
                        <span className="flex flex-wrap items-center gap-x-2 gap-y-1">
                            <span className={`truncate text-title font-semibold ${withdrawn ? 'text-mb-text-2' : 'text-mb-text'}`}>{user.username}</span>
                            <UserStatusBadges role={user.role} status={user.status} suspendedUntil={user.suspendedUntil} />
                        </span>
                        {/* 좁은 화면은 열 대신 한 줄 요약 */}
                        <span className="mt-0.5 block text-sm tabular-nums text-mb-text-2 md:hidden">
                            가입 {joined} · 최근 방문 {visited} · 평가 {formatCount(user.reviewCount)} · 글 {formatCount(user.postCount)} · 신고 {formatCount(user.reportsReceived)}
                        </span>
                    </span>
                </span>
                <span className="hidden text-body tabular-nums text-mb-text-2 md:block"><span className="sr-only">가입 </span>{joined}</span>
                <span className="hidden text-body tabular-nums text-mb-text-2 md:block"><span className="sr-only">최근 방문 </span>{visited}</span>
                <NumberCell label="평가" value={user.reviewCount} />
                <NumberCell label="글" value={user.postCount} />
                <NumberCell label="받은 신고" value={user.reportsReceived} />
            </Link>
        </li>
    )
}

function RowSkeletons() {
    return (
        <div className="overflow-hidden rounded-lg bg-mb-surface" aria-busy="true">
            {Array.from({ length: 6 }, (_, index) => (
                <div key={index} className="flex min-h-[60px] items-center gap-3 border-b border-mb-border px-4 py-3 last:border-b-0 md:px-5">
                    <Skeleton circle width={32} height={32} />
                    <div className="min-w-0 flex-1">
                        <Skeleton height={18} width="30%" />
                        <Skeleton height={14} width="55%" className="md:hidden" />
                    </div>
                </div>
            ))}
        </div>
    )
}

function emptyCopy(filters, update) {
    if (filters.q) {
        return {
            title: `‘${filters.q}’와 맞는 회원이 없습니다`,
            description: '아이디 일부, 회원 번호(#42), 가입 이메일 전체로 찾을 수 있습니다.',
            actionLabel: '검색어 지우기',
            onAction: () => update({ q: '' }),
        }
    }
    const byStatus = {
        ACTIVE: '활동 중인 회원이 없습니다',
        SUSPENDED: '정지 중인 회원이 없습니다',
        WITHDRAWN: '탈퇴한 회원이 없습니다',
        ADMIN: '관리자 계정이 없습니다',
    }
    return { title: byStatus[filters.status] ?? '아직 회원이 없습니다' }
}

export default function AdminUsersPage() {
    useDocumentTitle('회원 관리')
    const location = useLocation()
    const [searchParams, setSearchParams] = useSearchParams()
    const filters = readFilters(searchParams)
    const users = useRetainedData(adminUsersUrl(apiParams(filters)), 'Failed to fetch admin users')
    const [today] = useState(localToday)
    const listTopRef = useRef(null)

    if (users.forbidden) return <NotFoundPage />

    const update = (patch) => setSearchParams(writeFilters({ ...filters, page: 1, ...patch }), { replace: true })
    const changePage = (page) => {
        setSearchParams(writeFilters({ ...filters, page }))
        const top = listTopRef.current?.getBoundingClientRect().top
        if (top !== undefined && top < 0) window.scrollTo({ top: window.scrollY + top - 96 })
    }

    const data = users.data
    const items = data?.items ?? []
    const filtered = Boolean(filters.q) || filters.status !== DEFAULTS.status
    const sortLabel = USER_SORT_OPTIONS.find((option) => option.value === filters.sort).label

    return (
        <div className="pt-6">
            <div className="flex flex-wrap items-end justify-between gap-x-4 gap-y-1">
                <h1 className="text-headline font-bold leading-tight text-mb-text sm:text-display">회원</h1>
                <p className="pb-1 text-sm tabular-nums text-mb-text-2" role="status">
                    {data && !users.error && !users.busy ? `${filtered ? '' : '전체 '}${formatCount(data.totalElements)}명` : ''}
                </p>
            </div>

            <div className="mt-6 flex flex-col gap-3 md:flex-row md:items-center">
                <UserSearch value={filters.q} onChange={(q) => update({ q })} />
                <SegmentedControl
                    label="회원 상태"
                    items={USER_STATUS_OPTIONS}
                    value={filters.status}
                    onChange={(status) => update({ status })}
                    className="md:w-auto"
                />
                <Select
                    label="정렬"
                    value={filters.sort}
                    display={sortLabel}
                    options={USER_SORT_OPTIONS}
                    onChange={(sort) => update({ sort })}
                    className="self-start md:self-auto"
                />
            </div>

            <div ref={listTopRef} className="mt-4 scroll-mt-20">
                {users.error && (
                    <div className="flex items-center gap-2">
                        <ErrorNotice>회원 목록을 불러오지 못했습니다.</ErrorNotice>
                        <Button variant="ghost" className="px-3" onClick={users.retry}>다시 시도</Button>
                    </div>
                )}
                {!data && !users.error && <RowSkeletons />}
                {data && !users.error && items.length === 0 && (
                    <div className="mb-results" aria-busy={users.busy}>
                        <EmptyState {...emptyCopy(filters, update)} />
                    </div>
                )}
                {data && !users.error && items.length > 0 && (
                    <div className="mb-results" aria-busy={users.busy}>
                        <div aria-hidden="true" className={`hidden px-5 pb-2 text-sm text-mb-text-2 ${COLUMNS}`}>
                            <span>회원</span>
                            <span>가입일</span>
                            <span>최근 방문</span>
                            <span className="text-right">평가</span>
                            <span className="text-right">글</span>
                            <span className="text-right">받은 신고</span>
                        </div>
                        <ul className="divide-y divide-mb-border overflow-hidden rounded-lg bg-mb-surface">
                            {items.map((user) => (
                                <UserRow key={user.id} user={user} today={today} listSearch={location.search} />
                            ))}
                        </ul>
                        {data.totalPages > 1 && (
                            <div className="mt-6 flex justify-center">
                                <Pagination page={filters.page} totalPages={data.totalPages} onChange={changePage} label="회원 목록 페이지" />
                            </div>
                        )}
                    </div>
                )}
            </div>
        </div>
    )
}
