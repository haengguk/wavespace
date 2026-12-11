import { usePagedList } from '../../hooks/usePagedList'
import { Button, EmptyState, ErrorNotice } from '../ui'
import { PROFILE_FLUSH_ROWS } from '../profile/profileLayout'
import ListRow, { ListRowsSkeleton } from './ListRow'
import NewListLink from './NewListLink'

const PAGE_SIZE = 12

// 프로필의 "리스트" 탭. 탭이 열릴 때 마운트되어 스스로 불러옴.
// 내 프로필(mine)에서는 항목이 없는 리스트도 보임. 새로 만드는 링크는 넓은 화면은 탭 줄 오른쪽 끝(프로필 화면), 휴대폰은 목록 맨 아래
export default function UserLists({ userId, mine = false }) {
    const lists = usePagedList(`/api/users/${userId}/lists`, PAGE_SIZE)
    const initial = lists.loading && lists.items.length === 0

    return (
        <div>
            {lists.error && (
                <div className="mb-4 flex items-center gap-2">
                    <ErrorNotice>리스트를 불러오지 못했습니다.</ErrorNotice>
                    <Button variant="ghost" className="h-11 px-3" onClick={lists.items.length === 0 ? lists.reload : lists.loadMore}>다시 불러오기</Button>
                </div>
            )}

            {initial && <div className="-mt-6 [&>*]:border-t-0"><ListRowsSkeleton count={3} /></div>}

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
                <ul className={PROFILE_FLUSH_ROWS}>
                    {lists.items.map((list) => <ListRow key={list.id} list={list} titleAs="h3" showOwner={false} showPinned />)}
                </ul>
            )}

            {lists.loading && lists.items.length > 0 && (
                <div className="mt-4"><ListRowsSkeleton count={1} /></div>
            )}
            {!lists.loading && !lists.last && !lists.error && (
                <div className="mt-4 flex justify-center">
                    <Button variant="secondary" onClick={lists.loadMore}>더 보기</Button>
                </div>
            )}
            {mine && lists.items.length > 0 && <NewListLink className="-ml-3 mt-3 md:!hidden" />}
        </div>
    )
}
