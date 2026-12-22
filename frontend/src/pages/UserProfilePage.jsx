import { useEffect, useState } from 'react'
import { Navigate, useParams } from 'react-router-dom'
import api from '../api/axios'
import { useAuth } from '../context/authState'
import FollowButton from '../components/follow/FollowButton'
import FeedItem from '../components/home/FeedItem'
import FeedList, { FeedSkeleton } from '../components/home/FeedList'
import FollowListDialog from '../components/follow/FollowListDialog'
import RecentActivity from '../components/follow/RecentActivity'
import UserLists from '../components/lists/UserLists'
import DiaryTab from '../components/profile/DiaryTab'
import ListenLaterTab from '../components/profile/ListenLaterTab'
import PostRows from '../components/profile/PostRows'
import ProfileBody from '../components/profile/ProfileBody'
import ProfileHeader, { ProfileHeaderSkeleton } from '../components/profile/ProfileHeader'
import { PROFILE_CONTAINER, PROFILE_FLUSH_FEED } from '../components/profile/profileLayout'
import ProfilePicks from '../components/profile/ProfilePicks'
import ProfileRating from '../components/profile/ProfileRating'
import { ProfileBodySkeleton, RowTabSkeleton } from '../components/profile/ProfileSkeletons'
import TasteMatch from '../components/profile/TasteMatch'
import useProfilePicks from '../components/profile/useProfilePicks'
import useProfileTab from '../components/profile/useProfileTab'
import { useTasteMatch } from '../components/profile/useTasteMatch'
import { Button, EmptyState, ErrorNotice, SectionHeader, Tabs, tabPanelProps } from '../components/ui'
import { logError } from '../utils/logError'
import { patchCachedUserSummary } from '../utils/userSummary'
import { reviewAsFeedItem } from '../utils/reviewFeedItem'
import { isCanceled } from '../hooks/useApiData'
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

// 운영자는 회원처럼 취향을 나누는 계정이 아니라 소개와 쓴 글만 보임. 팔로우·취향 일치·평가·들은 기록 없음
function OperatorProfile({ userId, profile, cover }) {
    const posts = usePagedList(`/api/users/${userId}/posts`)
    const empty = posts.items.length === 0
    return (
        <>
            <ProfileHeader cover={cover} username={profile.username} avatarPath={profile.avatarPath} operator bio={profile.bio} />
            <section className={`${PROFILE_CONTAINER} pb-8 pt-8 md:pb-16 md:pt-10`}>
                <SectionHeader small title={`게시글 ${profile.postCount}`} />
                {posts.error && (
                    <div className="mt-4 flex items-center gap-2">
                        <ErrorNotice>목록을 불러오지 못했습니다.</ErrorNotice>
                        <Button variant="ghost" className="h-11 px-3" onClick={empty ? posts.reload : posts.loadMore}>다시 시도</Button>
                    </div>
                )}
                {(!empty || !(posts.loading || posts.error)) && (
                    <PostRows posts={posts.items} empty={<EmptyState className="mt-4" title="작성한 게시글이 없습니다" />} />
                )}
                {posts.loading && <RowTabSkeleton count={empty ? undefined : 1} />}
                {!posts.loading && !posts.last && !posts.error && (
                    <div className="mt-6 flex justify-center">
                        <Button variant="secondary" onClick={posts.loadMore}>더 보기</Button>
                    </div>
                )}
            </section>
        </>
    )
}

function UserProfileView({ userId }) {
    const { user } = useAuth()
    const [profile, setProfile] = useState(null)
    useDocumentTitle(profile?.username || '프로필')
    const [status, setStatus] = useState('loading')
    const { tab: activeTab, changeTab, tabsRef } = useProfileTab(TAB_ITEMS)
    const picks = useProfilePicks(userId)
    const [followDialog, setFollowDialog] = useState(null)
    const [retryKey, setRetryKey] = useState(0)
    const reviews = usePagedList(activeTab === 'reviews' ? `/api/users/${userId}/reviews?hasText=true` : null)
    const posts = usePagedList(activeTab === 'posts' ? `/api/users/${userId}/posts` : null)
    const tasteMatch = useTasteMatch(userId)

    useEffect(() => {
        const controller = new AbortController()
        api.get(`/api/users/${userId}`, { signal: controller.signal })
            .then((response) => {
                if (controller.signal.aborted) return
                setProfile(response.data)
                setStatus('ready')
            })
            .catch((error) => {
                if (isCanceled(error, controller.signal)) return
                logError('프로필을 불러오지 못했습니다.', error)
                setStatus(error.response?.status === 404 ? 'notFound' : 'error')
            })
        return () => controller.abort()
    }, [userId, retryKey])

    if (status === 'loading') {
        return (
            <div aria-busy="true">
                <ProfileHeaderSkeleton cover={picks.cover} />
                <div className={`${PROFILE_CONTAINER} pb-16 pt-8 md:pt-10`}>
                    <ProfileBodySkeleton />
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
                    actionTo={notFound ? '/community' : undefined}
                    onAction={notFound ? undefined : () => { setStatus('loading'); setRetryKey((k) => k + 1) }}
                />
            </div>
        )
    }

    if (user?.username === profile.username) {
        return <Navigate to="/profile" replace />
    }

    if (profile.operator) return <OperatorProfile userId={userId} profile={profile} cover={picks.cover} />

    const stats = [
        { key: 'ratings', label: '평가', value: profile.reviewCount, to: `/users/${userId}/history` },
        { key: 'followers', label: '팔로워', value: profile.followerCount, onClick: () => setFollowDialog('followers') },
        { key: 'following', label: '팔로잉', value: profile.followingCount, onClick: () => setFollowDialog('following') },
    ]
    const tabCounts = {
        // 리뷰 탭은 글(제목·본문)이 있는 것만. 별점만 남긴 평가는 위 평가 수와 평가 기록에
        reviews: profile.writtenReviewCount ?? null,
        diary: profile.listenCount,
        listenLater: profile.listenLaterCount,
        posts: profile.postCount,
        lists: profile.listCount,
    }
    const listTab = activeTab === 'reviews' || activeTab === 'posts'
    const list = activeTab === 'posts' ? posts : reviews
    const listReady = list.items.length > 0 || !(list.loading || list.error)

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
                cover={picks.cover}
                username={profile.username}
                avatarPath={profile.avatarPath}
                bio={profile.bio}
                stats={stats}
                action={(
                    <FollowButton
                        userId={profile.id}
                        username={profile.username}
                        avatarPath={profile.avatarPath}
                        followed={profile.followedByMe}
                        onChange={handleFollowChange}
                        emphasis="head"
                        size="lg"
                        className="flex-1 md:min-w-[148px] md:flex-none"
                    />
                )}
            />
            <ProfileBody
                intro={(
                    <>
                        <ProfilePicks picks={picks} />
                        <RecentActivity userId={userId} />
                    </>
                )}
                aside={(
                    <>
                        <TasteMatch match={tasteMatch} />
                        <ProfileRating url={`/api/users/${userId}/rating-stats`} />
                    </>
                )}
            >
                <div ref={tabsRef} className="scroll-mt-20">
                    <Tabs label={`${profile.username}님의 활동`} idBase="user-activity" value={activeTab} onChange={changeTab} items={TAB_ITEMS.map((item) => ({ ...item, count: tabCounts[item.key] }))} />
                </div>

                <div key={activeTab} {...tabPanelProps('user-activity', activeTab)} className="mb-tab-panel mt-6">
                    {listTab && list.error && (
                        <div className="mb-4 flex items-center gap-2">
                            <ErrorNotice>목록을 불러오지 못했습니다.</ErrorNotice>
                            <Button variant="ghost" className="h-11 px-3" onClick={list.items.length === 0 ? list.reload : list.loadMore}>다시 시도</Button>
                        </div>
                    )}

                    {activeTab === 'reviews' && listReady && (
                        reviews.items.length > 0 ? (
                            <FeedList className={PROFILE_FLUSH_FEED}>
                                {reviews.items.map((review) => (
                                    <li key={review.id}><FeedItem item={reviewAsFeedItem(review)} showAuthor={false} /></li>
                                ))}
                            </FeedList>
                        ) : (
                            <EmptyState title="작성한 리뷰가 없습니다" description="아직 남긴 리뷰가 없는 사용자입니다." />
                        )
                    )}

                    {activeTab === 'posts' && listReady && (
                        <PostRows
                            posts={posts.items}
                            empty={<EmptyState title="작성한 게시글이 없습니다" description="아직 남긴 게시글이 없는 사용자입니다." />}
                        />
                    )}

                    {listTab && list.loading && (
                        <div className={list.items.length > 0 ? '' : `${activeTab === 'posts' ? '-mt-4' : '-mt-6'} [&>*]:border-t-0`}>
                            {activeTab === 'posts'
                                ? <RowTabSkeleton count={list.items.length > 0 ? 1 : undefined} />
                                : <FeedSkeleton count={list.items.length > 0 ? 1 : undefined} />}
                        </div>
                    )}

                    {activeTab === 'diary' && <DiaryTab userId={userId} />}

                    {activeTab === 'listenLater' && <ListenLaterTab userId={userId} />}

                    {activeTab === 'lists' && <UserLists userId={userId} />}

                    {listTab && !list.loading && !list.last && !list.error && (
                        <div className="mt-6 flex justify-center">
                            <Button variant="secondary" onClick={list.loadMore}>더 보기</Button>
                        </div>
                    )}
                </div>
            </ProfileBody>

            {followDialog && (
                <FollowListDialog
                    userId={profile.id}
                    username={profile.username}
                    initialTab={followDialog}
                    onClose={() => setFollowDialog(null)}
                />
            )}
        </>
    )
}
