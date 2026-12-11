import { useEffect, useState } from 'react'
import { Navigate, useLocation, useParams, useSearchParams } from 'react-router-dom'
import api from '../api/axios'
import { useAuth } from '../context/authState'
import FollowButton from '../components/follow/FollowButton'
import FeedItem from '../components/home/FeedItem'
import FeedList from '../components/home/FeedList'
import FollowListDialog from '../components/follow/FollowListDialog'
import RecentActivity from '../components/follow/RecentActivity'
import RatingSummaryCard from '../components/profile/RatingSummaryCard'
import UserLists from '../components/lists/UserLists'
import DiaryTab from '../components/profile/DiaryTab'
import ListenLaterTab from '../components/profile/ListenLaterTab'
import PostRows from '../components/profile/PostRows'
import ProfileHeader, { ProfileHeaderSkeleton } from '../components/profile/ProfileHeader'
import { PROFILE_CONTAINER } from '../components/profile/profileLayout'
import ProfilePicks from '../components/profile/ProfilePicks'
import TasteMatchCard from '../components/profile/TasteMatchCard'
import { useTasteMatch } from '../components/profile/useTasteMatch'
import { Button, EmptyState, ErrorNotice, Skeleton, Tabs, tabPanelProps } from '../components/ui'
import { logError } from '../utils/logError'
import { patchCachedUserSummary } from '../utils/userSummary'
import { reviewAsFeedItem } from '../utils/reviewFeedItem'
import { usePagedList } from '../hooks/usePagedList'
import useDocumentTitle from '../hooks/useDocumentTitle'

const TAB_ITEMS = [
    { key: 'reviews', label: '리뷰' },
    { key: 'diary', label: '들은 기록' },
    { key: 'listenLater', label: '나중에 듣기' },
    { key: 'posts', label: '게시글' },
    { key: 'lists', label: '리스트' },
]

// 사용자가 바뀌면 상태를 새로 시작하도록 번호를 key로 쓴다.
export default function UserProfilePage() {
    const { userId } = useParams()
    return <UserProfileView key={userId} userId={userId} />
}

function UserProfileView({ userId }) {
    const { user } = useAuth()
    const [profile, setProfile] = useState(null)
    useDocumentTitle(profile?.username || '프로필')
    const [status, setStatus] = useState('loading')
    // 주소 쿼리(?tab=)와 state를 동기화해 뒤로가기·공유 시 선택한 탭 유지
    const location = useLocation()
    const [searchParams, setSearchParams] = useSearchParams()
    const requestedTab = searchParams.get('tab') ?? location.state?.tab
    const activeTab = TAB_ITEMS.some((item) => item.key === requestedTab) ? requestedTab : 'reviews'
    const changeTab = (next) => {
        setSearchParams(next === 'reviews' ? {} : { tab: next }, { replace: true })
    }
    const [followDialog, setFollowDialog] = useState(null)
    const [retryKey, setRetryKey] = useState(0)
    const reviews = usePagedList(activeTab === 'reviews' ? `/api/users/${userId}/reviews` : null)
    const posts = usePagedList(activeTab === 'posts' ? `/api/users/${userId}/posts` : null)
    const tasteMatch = useTasteMatch(userId)

    useEffect(() => {
        let active = true
        api.get(`/api/users/${userId}`)
            .then((response) => {
                if (!active) return
                setProfile(response.data)
                setStatus('ready')
            })
            .catch((error) => {
                logError('프로필을 불러오지 못했습니다.', error)
                if (active) setStatus(error.response?.status === 404 ? 'notFound' : 'error')
            })
        return () => { active = false }
    }, [userId, retryKey])

    if (status === 'loading') {
        return (
            <div aria-busy="true">
                <ProfileHeaderSkeleton />
                <div className={`${PROFILE_CONTAINER} pb-16 pt-8`}>
                    <Skeleton height={300} borderRadius={8} />
                </div>
            </div>
        )
    }

    if (status !== 'ready') {
        const notFound = status === 'notFound'
        return (
            <div className={`${PROFILE_CONTAINER} pb-16 pt-10`}>
                <EmptyState
                    titleAs="h1"
                    role={notFound ? undefined : 'alert'}
                    title={notFound ? '사용자를 찾을 수 없습니다' : '프로필을 불러오지 못했습니다'}
                    description={notFound ? '탈퇴했거나 존재하지 않는 사용자입니다.' : '네트워크 상태를 확인하고 다시 시도해 주세요.'}
                    actionLabel={notFound ? '커뮤니티로' : '다시 시도'}
                    actionTo={notFound ? '/board' : undefined}
                    onAction={notFound ? undefined : () => { setStatus('loading'); setRetryKey((k) => k + 1) }}
                />
            </div>
        )
    }

    if (user?.username === profile.username) {
        return <Navigate to="/profile" replace />
    }

    const stats = [
        { label: '리뷰', value: profile.reviewCount },
        { label: '들은 기록', value: profile.listenCount },
        { label: '게시글', value: profile.postCount },
    ]
    const listTab = activeTab === 'reviews' || activeTab === 'posts'
    const list = activeTab === 'posts' ? posts : reviews

    // 버튼의 낙관적 갱신과 되돌림에 맞춰 팔로워 수와 상태를 함께 바꿈
    const handleFollowChange = (next) => {
        setProfile((current) => ({
            ...current,
            followedByMe: next,
            followerCount: Math.max(0, current.followerCount + (next ? 1 : -1)),
        }))
        patchCachedUserSummary(userId, { followedByMe: next })
    }

    return (
        <>
            <ProfileHeader
                username={profile.username}
                avatarPath={profile.avatarPath}
                bio={profile.bio}
                followerCount={profile.followerCount}
                followingCount={profile.followingCount}
                onOpenFollow={setFollowDialog}
                stats={stats}
                action={(
                    <FollowButton
                        userId={profile.id}
                        username={profile.username}
                        followed={profile.followedByMe}
                        onChange={handleFollowChange}
                        className="h-12 w-full"
                    />
                )}
            />
            {/* 머리 띠 아래 본문. 첫 구역이 mt-6을 가져 띠와 32px 간격 */}
            <div className={`${PROFILE_CONTAINER} pb-8 pt-2 md:pb-16`}>

            <TasteMatchCard match={tasteMatch} className="mt-6" />

            <ProfilePicks userId={userId} />

            <RecentActivity userId={userId} />

            <Tabs className="mt-6" label={`${profile.username}의 활동`} idBase="user-activity" value={activeTab} onChange={changeTab} items={TAB_ITEMS} />

            <div key={activeTab} {...tabPanelProps('user-activity', activeTab)} className="mb-tab-panel mt-6">
                {listTab && list.error && (
                    <div className="mb-4 flex items-center gap-2">
                        <ErrorNotice>목록을 불러오지 못했습니다.</ErrorNotice>
                        <Button variant="ghost" className="h-11 px-3" onClick={list.items.length === 0 ? list.reload : list.loadMore}>다시 불러오기</Button>
                    </div>
                )}

                {activeTab === 'reviews' && !(reviews.loading && reviews.items.length === 0) && !(reviews.error && reviews.items.length === 0) && (
                    reviews.items.length > 0 ? (
                        <>
                        <RatingSummaryCard url={`/api/users/${userId}/rating-stats`} className="mb-4" />
                        <FeedList>
                            {reviews.items.map((review) => (
                                <li key={review.id}><FeedItem item={reviewAsFeedItem(review)} /></li>
                            ))}
                        </FeedList>
                        </>
                    ) : (
                        <EmptyState title="작성한 리뷰가 없습니다" description="아직 남긴 리뷰가 없는 사용자입니다." />
                    )
                )}

                {activeTab === 'posts' && !(posts.loading && posts.items.length === 0) && !(posts.error && posts.items.length === 0) && (
                    <PostRows
                        posts={posts.items}
                        empty={<EmptyState title="작성한 게시글이 없습니다" description="아직 남긴 게시글이 없는 사용자입니다." />}
                    />
                )}

                {listTab && list.loading && (
                    <div className="space-y-3" aria-busy="true">
                        <Skeleton height={140} borderRadius={8} count={list.items.length === 0 ? 2 : 1} />
                    </div>
                )}

                {activeTab === 'diary' && <DiaryTab userId={userId} />}

                {activeTab === 'listenLater' && <ListenLaterTab userId={userId} />}

                {activeTab === 'lists' && <UserLists userId={userId} />}

                {listTab && !list.loading && !list.last && !list.error && (
                    <div className="mt-4 flex justify-center">
                        <Button variant="secondary" onClick={list.loadMore}>더 보기</Button>
                    </div>
                )}
            </div>

            {followDialog && (
                <FollowListDialog
                    userId={profile.id}
                    username={profile.username}
                    initialTab={followDialog}
                    onClose={() => setFollowDialog(null)}
                />
            )}
            </div>
        </>
    )
}
