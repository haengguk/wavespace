import { useState } from 'react'
import { Link } from 'react-router-dom'
import { useCursorList } from '../../hooks/useCursorList'
import FollowSuggestions from '../follow/FollowSuggestions'
import { Button, ErrorNotice } from '../ui'
import ActivityStream from './ActivityStream'
import { FeedSkeleton } from './FeedList'

const FEED_URL = '/api/feed'
const PAGE_SIZE = 20

// followingCount가 null이면 아직 모르거나 불러오지 못한 상태이며, 빈 안내는 팔로잉이 있는 경우의 문구를 씀.
export default function FriendsFeed({ followingCount, refreshKey = 0 }) {
    const list = useCursorList(FEED_URL, PAGE_SIZE, { refreshKey })
    // 추천 카드에서 새로 팔로우하면 피드를 다시 불러올 수 있게 안내
    const [followedNew, setFollowedNew] = useState(false)

    const handleSuggestionFollow = (_id, next) => {
        if (next) setFollowedNew(true)
    }

    if (list.state === 'loading') return <FeedSkeleton />

    if (list.state === 'error') {
        return (
            <div className="flex items-center gap-2">
                <ErrorNotice>팔로잉 피드를 불러오지 못했습니다.</ErrorNotice>
                <Button variant="ghost" className="h-11 px-3" onClick={list.retry}>다시 시도</Button>
            </div>
        )
    }

    if (list.items.length === 0) {
        const none = followingCount === 0
        return (
            <section aria-labelledby="feed-empty-title">
                <h2 id="feed-empty-title" className="text-xl font-semibold text-mb-text">
                    {none ? '아직 팔로우하는 사람이 없습니다' : '팔로우한 사람의 새 활동이 아직 없습니다'}
                </h2>
                <p className="mt-1 text-body text-mb-text-2">
                    {none
                        ? '취향이 비슷한 사람을 팔로우하면 그 사람의 리뷰가 여기에 모입니다.'
                        : '팔로우한 사람이 평가를 남기면 여기에 나타납니다. 다른 사람도 둘러보세요.'}
                </p>
                {followedNew && (
                    <Button variant="secondary" className="mt-4" onClick={list.retry}>피드 새로 불러오기</Button>
                )}
                <FollowSuggestions className="mt-4" onFollowChange={handleSuggestionFollow} />
                <Link to="/members" className="-ml-3 mt-2 inline-flex h-11 items-center rounded-lg px-3 text-title font-semibold text-mb-accent-text hover:bg-mb-surface-2">회원 모두 보기</Link>
            </section>
        )
    }

    return <ActivityStream list={list} label="팔로잉 피드" />
}
