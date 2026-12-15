import { useState } from 'react'
import { Button, ErrorNotice } from '../ui'
import FeedItem from './FeedItem'
import FeedList from './FeedList'

// useCursorList 결과를 받아 활동 피드와 더 보기를 그림. 친구·전체 탭 공용
export default function ActivityStream({ list, label }) {
    const [now] = useState(() => Date.now())
    return (
        <section aria-label={label}>
            <FeedList>
                {list.items.map((item) => (
                    <li key={item.activityId}><FeedItem item={item} now={now} /></li>
                ))}
            </FeedList>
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
