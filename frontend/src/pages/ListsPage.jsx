import { useNavigate, useSearchParams } from 'react-router-dom'
import { Plus } from 'lucide-react'
import { useAuth } from '../context/authState'
import ListRow, { ListRowsSkeleton } from '../components/lists/ListRow'
import { BrowseLayout, Button, EmptyState, ErrorNotice, SegmentedControl, Skeleton } from '../components/ui'
import { usePagedList } from '../hooks/usePagedList'
import useDocumentTitle from '../hooks/useDocumentTitle'

const PAGE_SIZE = 12
const SORTS = {
    popular: { label: '인기순', heading: '인기 리스트' },
    recent: { label: '최신순', heading: '최근 리스트' },
}
const SORT_ITEMS = Object.entries(SORTS).map(([key, item]) => ({ key, label: item.label }))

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

            {firstLoad && <ListRowsSkeleton />}

            {!lists.loading && !lists.error && lists.items.length === 0 && (
                <EmptyState
                    title="아직 공개된 리스트가 없습니다"
                    description="좋아하는 곡과 앨범을 모아 첫 리스트를 만들어 보세요."
                    actionLabel={canCreate ? '리스트 만들기' : '로그인하고 만들기'}
                    onAction={onCreate}
                />
            )}

            {lists.items.length > 0 && (
                <ul className="mb-rise">
                    {lists.items.map((list) => <ListRow key={list.id} list={list} />)}
                </ul>
            )}

            {lists.items.length > 0 && lists.loading && <Skeleton height={112} borderRadius={10} className="mt-4" />}

            {!lists.loading && !lists.last && !lists.error && (
                <div className="mt-6 flex justify-center">
                    <Button variant="secondary" onClick={lists.loadMore}>더 보기</Button>
                </div>
            )}
        </>
    )
}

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
            actions={(
                <Button onClick={create}>
                    <Plus className="h-4 w-4" aria-hidden="true" />
                    리스트 만들기
                </Button>
            )}
            filterLabel="리스트 정렬"
            filters={<SegmentedControl label="정렬" items={SORT_ITEMS} value={sort} onChange={changeSort} className="w-fit" />}
        >
            <ListFeed key={sort} sort={sort} canCreate={Boolean(user)} onCreate={create} />
        </BrowseLayout>
    )
}
