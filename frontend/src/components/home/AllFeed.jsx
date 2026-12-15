import { useCursorList } from '../../hooks/useCursorList'
import { Button, EmptyState, ErrorNotice } from '../ui'
import ActivityStream from './ActivityStream'
import { FeedSkeleton } from './FeedList'

const ALL_FEED_URL = '/api/feed/all'
const PAGE_SIZE = 20

export default function AllFeed({ refreshKey = 0 }) {
    const list = useCursorList(ALL_FEED_URL, PAGE_SIZE, { refreshKey })

    if (list.state === 'loading') return <FeedSkeleton />

    if (list.state === 'error') {
        return (
            <div className="flex items-center gap-2">
                <ErrorNotice>전체 활동을 불러오지 못했습니다.</ErrorNotice>
                <Button variant="ghost" className="h-11 px-3" onClick={list.retry}>다시 시도</Button>
            </div>
        )
    }

    if (list.items.length === 0) {
        return (
            <EmptyState
                title="아직 남겨진 활동이 없습니다"
                description="첫 리뷰를 남겨 타임라인을 채워 보세요."
                actionLabel="음악 찾기"
                actionTo="/songs"
            />
        )
    }

    return <ActivityStream list={list} label="전체 활동" />
}
