import { useEffect, useRef, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { Search } from 'lucide-react'
import { useAuth } from '../context/authState'
import FollowSuggestions from '../components/follow/FollowSuggestions'
import MemberRow from '../components/members/MemberRow'
import { BrowseLayout, Button, EmptyState, ErrorNotice, FilterDisclosure, InlineSelect, Pagination, Skeleton } from '../components/ui'
import useDocumentTitle from '../hooks/useDocumentTitle'
import { useKeptResult } from '../hooks/useKeptResult'

const PAGE_SIZE = 20
// 아이디 최대 길이와 같음. 더 긴 검색어는 어떤 회원과도 맞지 않음
const MAX_QUERY = 20
const SORTS = [
    { value: 'active', label: '활발한 순' },
    { value: 'followers', label: '팔로워 많은 순' },
    { value: 'new', label: '최근 가입 순' },
]
const sortLabel = (value) => SORTS.find((sort) => sort.value === value).label

function readFilters(searchParams) {
    const sortKey = searchParams.get('sort')
    const page = Number(searchParams.get('page'))
    return {
        sort: SORTS.some((sort) => sort.value === sortKey) ? sortKey : 'active',
        q: (searchParams.get('q') || '').trim().slice(0, MAX_QUERY),
        page: Number.isInteger(page) && page > 1 ? page : 1,
    }
}

// 기본값은 주소에서 빼서 '/members'가 첫 화면 그대로 남음
function writeFilters(filters) {
    const params = {}
    if (filters.sort !== 'active') params.sort = filters.sort
    if (filters.q) params.q = filters.q
    if (filters.page > 1) params.page = String(filters.page)
    return params
}

function apiUrl(filters) {
    const params = new URLSearchParams({ sort: filters.sort, page: String(filters.page - 1), size: String(PAGE_SIZE) })
    if (filters.q) params.set('q', filters.q)
    return `/api/users?${params}`
}

// 입력을 멈춘 뒤 주소에 반영. 다른 곳(검색어 지우기·뒤로 가기)에서 주소가 바뀌면 입력칸도 따라감
function MemberSearch({ value, onChange, className = '' }) {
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
            className={`relative ${className}`}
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
                placeholder="아이디"
                aria-label="회원 아이디 검색"
                autoComplete="off"
                spellCheck={false}
                className="h-11 w-full rounded-lg bg-mb-surface pl-9 pr-3 text-base text-mb-text placeholder:text-mb-text-2 md:text-body"
            />
        </form>
    )
}

function RowSkeletons() {
    return (
        <div className="overflow-hidden rounded-lg bg-mb-surface" aria-hidden="true">
            {Array.from({ length: 6 }, (_, index) => (
                <div key={index} className="flex min-h-[72px] items-center gap-3 border-b border-mb-border px-4 py-3 last:border-b-0">
                    <Skeleton circle width={48} height={48} />
                    <div className="min-w-0 flex-1">
                        <Skeleton height={20} width="35%" />
                        <Skeleton height={16} width="60%" />
                    </div>
                </div>
            ))}
        </div>
    )
}

function SortNote({ sort }) {
    if (sort !== 'active') return null
    return <p className="px-1 text-sm text-mb-text-2">활발한 순은 최근 30일에 쓴 리뷰 수 기준입니다.</p>
}

// 뮤직보드 Members 목록을 옮긴 짜임: 왼쪽 회원 행, 오른쪽 이름 검색과 정렬. 좁은 화면은 목록 위 한 줄 필터
export default function MembersPage() {
    useDocumentTitle('회원')
    const { user } = useAuth()
    const [searchParams, setSearchParams] = useSearchParams()
    const filters = readFilters(searchParams)
    const members = useKeptResult(apiUrl(filters), '회원 목록을 불러오지 못했습니다.')
    const mainRef = useRef(null)
    // 추천 카드와 목록 행이 같은 회원을 보일 수 있어 팔로우 상태를 화면에서 하나로 맞춤
    const [followOverrides, setFollowOverrides] = useState({})

    const update = (patch) => setSearchParams(writeFilters({ ...filters, page: 1, ...patch }), { replace: true })
    const setFollowed = (userId, next) => setFollowOverrides((prev) => ({ ...prev, [userId]: next }))

    const changePage = (page) => {
        setSearchParams(writeFilters({ ...filters, page }))
        const top = mainRef.current?.getBoundingClientRect().top
        if (top !== undefined && top < 0) window.scrollTo({ top: window.scrollY + top - 96 })
    }

    const data = members.data
    const firstLoad = !data && !members.error
    const items = data?.items ?? []
    const hasResults = items.length > 0 && !members.error
    const enter = members.changed ? 'mb-rise' : 'mb-fade-in'
    const showSuggestions = Boolean(user) && !filters.q && filters.page === 1

    let empty = { title: '아직 회원이 없습니다' }
    if (filters.q) {
        empty = { title: `‘${filters.q}’에 맞는 회원이 없습니다`, description: '아이디의 일부만 입력해도 찾을 수 있습니다.', actionLabel: '검색어 지우기', onAction: () => update({ q: '' }) }
    } else if (filters.sort === 'active') {
        empty = { title: '최근 30일에 리뷰를 쓴 회원이 없습니다', actionLabel: '팔로워 많은 순으로 보기', onAction: () => update({ sort: 'followers' }) }
    }

    return (
        <BrowseLayout
            title="회원"
            mainRef={mainRef}
            sideLabel="회원 검색과 정렬"
            side={(
                <>
                    <div className="space-y-2 lg:hidden">
                        <div className="flex items-center gap-2">
                            <MemberSearch value={filters.q} onChange={(q) => update({ q })} className="min-w-0 flex-1" />
                            <InlineSelect label="정렬" value={filters.sort} display={sortLabel(filters.sort)} onChange={(sort) => update({ sort })}>
                                {SORTS.map((sort) => <option key={sort.value} value={sort.value}>{sort.label}</option>)}
                            </InlineSelect>
                        </div>
                        <SortNote sort={filters.sort} />
                    </div>
                    <div className="hidden space-y-3 lg:block">
                        <MemberSearch value={filters.q} onChange={(q) => update({ q })} />
                        <FilterDisclosure
                            label="정렬 기준"
                            valueLabel={sortLabel(filters.sort)}
                            options={SORTS}
                            value={filters.sort}
                            onChange={(sort) => update({ sort })}
                            clearable={false}
                        />
                        <SortNote sort={filters.sort} />
                    </div>
                </>
            )}
        >
            {showSuggestions && (
                <FollowSuggestions
                    size={3}
                    title="나와 취향이 비슷한 사람"
                    className="mb-8"
                    onFollowChange={setFollowed}
                    followedFor={(userId) => followOverrides[userId]}
                />
            )}

            {showSuggestions && <h2 className="mb-3 text-lg font-semibold text-mb-text">{sortLabel(filters.sort)}</h2>}
            <p className="sr-only" role="status">
                {hasResults && !members.busy ? `회원 ${data.totalElements.toLocaleString()}명` : ''}
            </p>

            {members.error && (
                <div className="flex items-center gap-2">
                    <ErrorNotice>회원 목록을 불러오지 못했습니다.</ErrorNotice>
                    <Button variant="ghost" className="h-11 px-3" onClick={members.retry}>다시 시도</Button>
                </div>
            )}

            {firstLoad && <RowSkeletons />}

            {data && !members.error && items.length === 0 && (
                <EmptyState className={`mb-results ${members.busy ? '' : enter}`} {...empty} />
            )}

            {hasResults && (
                <div className="mb-results" aria-busy={members.busy}>
                    <ul key={members.url} className={`${enter} divide-y divide-mb-border overflow-hidden rounded-lg bg-mb-surface`}>
                        {items.map((member) => (
                            <li key={member.id}>
                                <MemberRow
                                    member={member}
                                    self={user?.username === member.username}
                                    followed={followOverrides[member.id] ?? member.followedByMe}
                                    onFollowChange={(next) => setFollowed(member.id, next)}
                                />
                            </li>
                        ))}
                    </ul>
                    <div className="mt-8 flex justify-center">
                        <Pagination page={filters.page} totalPages={data.totalPages} onChange={changePage} label="회원 목록 페이지" />
                    </div>
                </div>
            )}
        </BrowseLayout>
    )
}
