import { useApiList } from '../../hooks/useApiList'
import { Button, ErrorNotice, SectionHeader } from '../ui'
import ListRow, { ListRowsSkeleton } from './ListRow'

const SHOWN = 3
const toOthers = (currentId) => (items) => items.filter((list) => list.id !== currentId).slice(0, SHOWN)

// 리스트 상세 맨 아래의 '같은 작성자의 다른 리스트'. 리스트 탐색과 같은 줄 목록이고, 제목 옆 화살표로 작성자 프로필의 리스트 탭 이동.
// 없으면 섹션을 통째로 숨김
export default function OtherLists({ ownerId, ownerName, currentId, mine = false, className = '' }) {
    // 현재 리스트를 걸러도 SHOWN개가 남도록 한 개 더 받음
    const { items, state, retry } = useApiList(`/api/users/${ownerId}/lists?size=${SHOWN + 1}`, toOthers(currentId))

    if (state === 'ready' && items.length === 0) return null

    return (
        <section aria-label={`${ownerName}님의 다른 리스트`} className={className}>
            <SectionHeader
                title={`${ownerName}님의 다른 리스트`}
                to={mine ? '/profile' : `/users/${ownerId}`}
                state={{ tab: 'lists' }}
                moreLabel="모두 보기"
            />
            {state === 'loading' && <ListRowsSkeleton count={1} />}
            {state === 'error' && (
                <div className="flex items-center gap-2">
                    <ErrorNotice>다른 리스트를 불러오지 못했습니다.</ErrorNotice>
                    <Button variant="ghost" className="h-11 px-3" onClick={retry}>다시 시도</Button>
                </div>
            )}
            {state === 'ready' && (
                <ul>
                    {/* 작성자는 섹션 제목에 있어 줄마다 되풀이하지 않음 */}
                    {items.map((list) => <ListRow key={list.id} list={list} titleAs="h3" showOwner={false} />)}
                </ul>
            )}
        </section>
    )
}
