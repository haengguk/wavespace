import { Button, ErrorNotice, Skeleton } from '../ui'
import FeedItem from './FeedItem'

export function FeedSkeleton() {
    return (
        <div aria-busy="true" className="space-y-3">
            <Skeleton height={176} borderRadius={18} count={3} className="mb-3" />
        </div>
    )
}

// useCursorList 결과를 받아 활동 카드 목록과 더 보기를 그림. 친구·전체 탭 공용
export default function ActivityStream({ list, label }) {
    return (
        <section aria-label={label}>
            <ul className="space-y-3">
                {list.items.map((item) => (
                    <li key={item.activityId}><FeedItem item={item} /></li>
                ))}
            </ul>
            {list.moreError && <ErrorNotice className="mt-3">더 불러오지 못했습니다. 다시 시도해 주세요.</ErrorNotice>}
            {list.hasMore ? (
                <div className="mt-4 flex justify-center">
                    <Button variant="secondary" loading={list.loadingMore} onClick={list.loadMore}>더 보기</Button>
                </div>
            ) : (
                <p className="mt-6 text-center text-sm text-mb-text-2">모든 활동을 확인했습니다.</p>
            )}
        </section>
    )
}
