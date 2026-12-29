import { useLayoutEffect, useRef, useState } from 'react'
import { itemKey } from '../../hooks/useListSnapshot'
import { openRow } from '../../utils/listMotion'
import { Button, ErrorNotice } from '../ui'
import FeedItem from './FeedItem'
import FeedList from './FeedList'
import FoldedReviews from './FoldedReviews'
import RatingGroup from './RatingGroup'

// useCursorList 결과를 받아 활동 피드와 더 보기를 그림. 친구·전체 탭 공용
export default function ActivityStream({ list, label }) {
    const [now] = useState(() => Date.now())
    const listRef = useRef(null)
    // 이어 받는 사이 묶음의 최근 평가가 지워지면 같은 묶음이 다음 페이지에 또 올 수 있어 하나만 남김
    const items = [...new Map(list.items.map((item) => [itemKey(item), item])).values()]
    const [first, second] = items.map(itemKey)
    const firstRef = useRef(first)
    // 방금 남긴 평가로 다시 받아 맨 위에 하나가 더해진 때만 그 줄이 열리며 나타남
    useLayoutEffect(() => {
        const previous = firstRef.current
        firstRef.current = first
        if (previous !== first && previous !== undefined && previous === second) openRow(listRef.current.firstElementChild)
    }, [first, second])
    return (
        <section aria-label={label}>
            <FeedList ref={listRef}>
                {items.map((item) => (
                    <li key={itemKey(item)}>
                        {item.ratingGroup && <RatingGroup item={item} now={now} />}
                        {item.moreReviews && <FoldedReviews item={item} more={item.moreReviews} now={now} />}
                        {!item.ratingGroup && !item.moreReviews && <FeedItem item={item} now={now} />}
                    </li>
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
