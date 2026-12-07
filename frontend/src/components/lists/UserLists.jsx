import { Plus } from 'lucide-react'
import { usePagedList } from '../../hooks/usePagedList'
import { Button, EmptyState, ErrorNotice, Skeleton } from '../ui'
import ListCard from './ListCard'

const PAGE_SIZE = 12

// 프로필의 "리스트" 탭. 탭이 열릴 때 마운트되어 스스로 불러옴.
// 내 프로필(mine)에서는 항목이 없는 리스트도 보이고 새로 만드는 단추가 붙음.
export default function UserLists({ userId, mine = false }) {
    const lists = usePagedList(`/api/users/${userId}/lists`, PAGE_SIZE)
    const initial = lists.loading && lists.items.length === 0

    return (
        <div>
            {mine && lists.items.length > 0 && (
                <div className="mb-4 flex justify-end">
                    <Button variant="secondary" to="/lists/new">
                        <Plus className="h-4 w-4" aria-hidden="true" />
                        리스트 만들기
                    </Button>
                </div>
            )}

            {lists.error && (
                <div className="mb-4 flex items-center gap-2">
                    <ErrorNotice>리스트를 불러오지 못했습니다.</ErrorNotice>
                    <Button variant="ghost" className="h-11 px-3" onClick={lists.items.length === 0 ? lists.reload : lists.loadMore}>다시 불러오기</Button>
                </div>
            )}

            {initial && (
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3" aria-busy="true">
                    <Skeleton height={176} borderRadius={8} />
                    <Skeleton height={176} borderRadius={8} className="max-sm:hidden" />
                </div>
            )}

            {!lists.loading && !lists.error && lists.items.length === 0 && (
                mine ? (
                    <EmptyState
                        title="아직 만든 리스트가 없습니다"
                        description="좋아하는 곡과 앨범을 모아 나만의 리스트를 만들어 보세요."
                        actionLabel="리스트 만들기"
                        actionTo="/lists/new"
                    />
                ) : (
                    <EmptyState title="공개한 리스트가 없습니다" description="아직 리스트를 올리지 않은 사용자입니다." />
                )
            )}

            {lists.items.length > 0 && (
                <ul className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
                    {lists.items.map((list) => <li key={list.id} className="min-w-0"><ListCard list={list} showPinned /></li>)}
                </ul>
            )}

            {lists.loading && lists.items.length > 0 && (
                <div className="mt-4" aria-busy="true"><Skeleton height={176} borderRadius={8} /></div>
            )}
            {!lists.loading && !lists.last && !lists.error && (
                <div className="mt-4 flex justify-center">
                    <Button variant="secondary" onClick={lists.loadMore}>더 보기</Button>
                </div>
            )}
        </div>
    )
}
