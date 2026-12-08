import { useApiList } from '../../hooks/useApiList'
import { Button, ErrorNotice, SectionHeader, Skeleton } from '../ui'
import ListFeedCard from './ListFeedCard'

const SHOWN = 3
const toOthers = (currentId) => (items) => items.filter((list) => list.id !== currentId).slice(0, SHOWN)

// 상세 사이드의 '같은 작성자의 다른 리스트'. 겹친 커버 카드를 한 열로 쌓고, 제목 옆 화살표로 작성자 프로필의 리스트 탭 이동.
// 없으면 섹션을 통째로 숨김
export default function OtherLists({ ownerId, ownerName, currentId, mine = false }) {
    // 현재 리스트를 걸러도 SHOWN개가 남도록 한 개 더 받음
    const { items, state, retry } = useApiList(`/api/users/${ownerId}/lists?size=${SHOWN + 1}`, toOthers(currentId))

    if (state === 'ready' && items.length === 0) return null

    return (
        <section aria-label={`${ownerName}의 다른 리스트`}>
            <SectionHeader
                title={`${ownerName}의 다른 리스트`}
                to={mine ? '/profile' : `/users/${ownerId}`}
                state={{ tab: 'lists' }}
                moreLabel="전체 보기"
            />
            {state === 'loading' && <Skeleton height={220} borderRadius={8} />}
            {state === 'error' && (
                <div className="flex items-center gap-2">
                    <ErrorNotice>다른 리스트를 불러오지 못했습니다.</ErrorNotice>
                    <Button variant="ghost" className="h-11 px-3" onClick={retry}>다시 시도</Button>
                </div>
            )}
            {state === 'ready' && (
                <ul className="divide-y divide-mb-border overflow-hidden rounded-lg border border-mb-border/80 bg-mb-surface">
                    {items.map((list) => (
                        <li key={list.id}><ListFeedCard list={list} compact headingLevel="h3" /></li>
                    ))}
                </ul>
            )}
        </section>
    )
}
