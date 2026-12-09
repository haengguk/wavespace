import { useRef, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { useAuth } from '../context/authState'
import FollowSuggestions from '../components/follow/FollowSuggestions'
import MemberRow from '../components/members/MemberRow'
import { BrowseLayout, Button, EmptyState, ErrorNotice, FilterDisclosure, Pagination, SearchInput, Select, Skeleton } from '../components/ui'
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
// 보는 사람 기준 정렬이라 로그인했을 때만. 비로그인이 이 주소로 오면 활발한 순
const SIGNED_IN_SORTS = [...SORTS, { value: 'taste', label: '취향이 비슷한 순' }]
const SORT_NOTES = {
    active: '활발한 순은 최근 30일에 쓴 리뷰 수 기준입니다.',
    taste: '같이 평가한 아티스트가 5팀 이상인 회원만 나옵니다. 매일 새벽에 다시 계산합니다.',
}

function readFilters(searchParams, sorts) {
    const sortKey = searchParams.get('sort')
    const page = Number(searchParams.get('page'))
    return {
        sort: sorts.some((sort) => sort.value === sortKey) ? sortKey : 'active',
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

function MemberSearch({ value, onChange, className = '' }) {
    return (
        <SearchInput
            value={value}
            onChange={onChange}
            maxLength={MAX_QUERY}
            placeholder="사용자 이름"
            label="사용자 이름으로 회원 검색"
            formLabel="회원 검색"
            className={className}
        />
    )
}

function RowSkeletons() {
    return (
        <div className="overflow-hidden rounded-lg border border-mb-border/80 bg-mb-surface" aria-hidden="true">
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
    if (!SORT_NOTES[sort]) return null
    return <p className="px-1 text-sm text-mb-text-2">{SORT_NOTES[sort]}</p>
}

// 뮤직보드 Members 목록을 옮긴 짜임: 왼쪽 회원 행, 오른쪽 이름 검색과 정렬. 좁은 화면은 목록 위 한 줄 필터
export default function MembersPage() {
    useDocumentTitle('회원')
    const { user, loading } = useAuth()
    const [searchParams, setSearchParams] = useSearchParams()
    const sorts = user ? SIGNED_IN_SORTS : SORTS
    const sortLabel = (value) => sorts.find((sort) => sort.value === value).label
    const filters = readFilters(searchParams, sorts)
    // 취향 순과 행의 취향 일치·팔로우 여부가 보는 사람에 따라 달라 세션 복구가 끝난 뒤에 조회
    const members = useKeptResult(loading ? null : apiUrl(filters), '회원 목록을 불러오지 못했습니다.')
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
    // 추천 맨 앞이 취향 이웃이라 취향 순에서는 목록 첫 줄과 겹쳐 생략
    const showSuggestions = Boolean(user) && !filters.q && filters.page === 1 && filters.sort !== 'taste'

    let empty = { title: '아직 회원이 없습니다' }
    if (filters.q) {
        empty = { title: `‘${filters.q}’에 맞는 회원이 없습니다`, description: '사용자 이름의 일부만 입력해도 찾을 수 있습니다.', actionLabel: '검색어 지우기', onAction: () => update({ q: '' }) }
    } else if (filters.sort === 'active') {
        empty = { title: '최근 30일에 리뷰를 쓴 회원이 없습니다', actionLabel: '팔로워 많은 순으로 보기', onAction: () => update({ sort: 'followers' }) }
    } else if (filters.sort === 'taste') {
        empty = { title: '아직 취향이 비슷한 회원을 찾지 못했습니다', description: '평가한 아티스트가 겹치는 회원이 생기면 여기에 나타납니다.', actionLabel: '활발한 순으로 보기', onAction: () => update({ sort: 'active' }) }
    }

    return (
        <BrowseLayout
            title="회원"
            mainRef={mainRef}
            sideLabel="회원 검색과 정렬"
            stickySide
            side={(
                <>
                    <div className="space-y-2 lg:hidden">
                        <div className="flex items-center gap-2">
                            <MemberSearch value={filters.q} onChange={(q) => update({ q })} className="min-w-0 flex-1" />
                            <Select label="정렬" value={filters.sort} display={sortLabel(filters.sort)} options={sorts} onChange={(sort) => update({ sort })} />
                        </div>
                        <SortNote sort={filters.sort} />
                    </div>
                    <div className="hidden space-y-3 lg:block">
                        <MemberSearch value={filters.q} onChange={(q) => update({ q })} />
                        <FilterDisclosure
                            label="정렬 기준"
                            valueLabel={sortLabel(filters.sort)}
                            options={sorts}
                            value={filters.sort}
                            onChange={(sort) => update({ sort })}
                            clearable={false}
                            defaultOpen
                        />
                        <SortNote sort={filters.sort} />
                    </div>
                </>
            )}
        >
            {showSuggestions && (
                <FollowSuggestions
                    size={3}
                    title="팔로우할 만한 회원"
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
                    <ul key={members.url} className={`${enter} divide-y divide-mb-border overflow-hidden rounded-lg border border-mb-border/80 bg-mb-surface`}>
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
