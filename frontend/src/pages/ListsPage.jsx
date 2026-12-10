import { useNavigate, useSearchParams } from 'react-router-dom'
import { Plus } from 'lucide-react'
import { useAuth } from '../context/authState'
import ListFeedCard from '../components/lists/ListFeedCard'
import { BrowseLayout, Button, EmptyState, ErrorNotice, FilterDisclosure, Select, Skeleton } from '../components/ui'
import { usePagedList } from '../hooks/usePagedList'
import useDocumentTitle from '../hooks/useDocumentTitle'

const PAGE_SIZE = 12
const SORTS = {
    popular: { label: '인기순', heading: '인기 리스트' },
    recent: { label: '최신순', heading: '최근 리스트' },
}
const SORT_OPTIONS = Object.entries(SORTS).map(([value, item]) => ({ value, label: item.label }))
// 뮤직보드 Top Lists처럼 흰 판 하나를 구분선으로 나눈 피드. 카드를 한 장씩 띄우면 커버 띠보다 테두리가 먼저 읽힘
const PANEL = 'divide-y divide-mb-border overflow-hidden rounded-lg border border-mb-border/80 bg-mb-surface'

function ListFeed({ sort, canCreate, onCreate }) {
    const lists = usePagedList(`/api/lists?sort=${sort}`, PAGE_SIZE)
    const firstLoad = lists.loading && lists.items.length === 0

    return (
        <>
            {lists.error && (
                <div className="mb-4 flex items-center gap-2">
                    <ErrorNotice>리스트를 불러오지 못했습니다.</ErrorNotice>
                    <Button variant="ghost" className="h-11 px-3" onClick={lists.items.length === 0 ? lists.reload : lists.loadMore}>다시 시도</Button>
                </div>
            )}

            {firstLoad && (
                <div className={PANEL} aria-busy="true">
                    {Array.from({ length: 3 }, (_, i) => (
                        <div key={i} className="p-4 sm:p-5">
                            <Skeleton height={88} width="70%" borderRadius={4} />
                            <Skeleton height={20} width="45%" className="mt-3" />
                            <Skeleton count={2} />
                        </div>
                    ))}
                </div>
            )}

            {!lists.loading && !lists.error && lists.items.length === 0 && (
                <EmptyState
                    title="아직 공개된 리스트가 없습니다"
                    description="좋아하는 곡과 앨범을 모아 첫 리스트를 만들어 보세요."
                    actionLabel={canCreate ? '리스트 만들기' : '로그인하고 만들기'}
                    onAction={onCreate}
                />
            )}

            {lists.items.length > 0 && (
                <ul className={`mb-rise ${PANEL}`}>
                    {lists.items.map((list) => (
                        <li key={list.id}><ListFeedCard list={list} /></li>
                    ))}
                </ul>
            )}

            {lists.items.length > 0 && lists.loading && <Skeleton height={160} borderRadius={8} className="mt-4" />}

            {!lists.loading && !lists.last && !lists.error && (
                <div className="mt-6 flex justify-center">
                    <Button variant="secondary" onClick={lists.loadMore}>더 보기</Button>
                </div>
            )}
        </>
    )
}

// 뮤직보드 Top Lists 구성: 왼쪽은 구분선으로 나눈 리스트 피드, 오른쪽은 정렬 카드와 만들기. 모바일은 정렬·만들기가 목록 위 한 줄로
export default function ListsPage() {
    useDocumentTitle('리스트')
    const { user } = useAuth()
    const navigate = useNavigate()
    const [searchParams, setSearchParams] = useSearchParams()
    const sort = searchParams.get('sort') === 'recent' ? 'recent' : 'popular'

    const changeSort = (key) => setSearchParams(key === 'recent' ? { sort: 'recent' } : {}, { replace: true })
    // 만들기는 로그인이 필요해 로그인 뒤 편집기로 돌아오게 보냄
    const create = () => navigate(user ? '/lists/new' : '/login', user ? undefined : { state: { from: { pathname: '/lists/new' } } })

    return (
        <BrowseLayout
            title={SORTS[sort].heading}
            side={(
                <>
                    <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-mb-border/80 bg-mb-surface p-2 pl-3 lg:hidden">
                        <Select label="정렬 기준" value={sort} options={SORT_OPTIONS} onChange={changeSort} className="-ml-2" />
                        <Button onClick={create}>
                            <Plus className="h-4 w-4" aria-hidden="true" />
                            리스트 만들기
                        </Button>
                    </div>
                    {/* 커뮤니티 사이드와 같은 짜임: 정렬 카드 바로 아래 전폭 만들기 단추 */}
                    <div className="hidden space-y-3 lg:block">
                        <FilterDisclosure
                            label="정렬 기준"
                            valueLabel={SORTS[sort].label}
                            options={SORT_OPTIONS}
                            value={sort}
                            onChange={changeSort}
                            clearable={false}
                            defaultOpen
                        />
                        <Button onClick={create} className="w-full">
                            <Plus className="h-4 w-4" aria-hidden="true" />
                            리스트 만들기
                        </Button>
                    </div>
                </>
            )}
            sideLabel="정렬과 만들기"
            stickySide
        >
            <ListFeed key={sort} sort={sort} canCreate={Boolean(user)} onCreate={create} />
        </BrowseLayout>
    )
}
