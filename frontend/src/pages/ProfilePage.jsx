import { useCallback, useEffect, useRef, useState } from 'react'
import { Link, Navigate, useLocation, useNavigate, useSearchParams } from 'react-router-dom'
import api from '../api/axios'
import { useAuth } from '../context/authState'
import { useToast } from '../context/toastState'
import EmailVerifyBanner from '../components/auth/EmailVerifyBanner'
import FeedItem from '../components/home/FeedItem'
import FeedList from '../components/home/FeedList'
import FollowListDialog from '../components/follow/FollowListDialog'
import RecentActivity from '../components/follow/RecentActivity'
import UserLists from '../components/lists/UserLists'
import DiaryTab from '../components/profile/DiaryTab'
import ListenLaterTab from '../components/profile/ListenLaterTab'
import PostRows from '../components/profile/PostRows'
import ProfileHeader, { ProfileHeaderSkeleton } from '../components/profile/ProfileHeader'
import { PROFILE_CONTAINER } from '../components/profile/profileLayout'
import ProfilePicks from '../components/profile/ProfilePicks'
import RatingSummaryCard from '../components/profile/RatingSummaryCard'
import { Button, CoverCard, EmptyState, ErrorNotice, Skeleton, Tabs, tabPanelProps } from '../components/ui'
import { logError } from '../utils/logError'
import { reviewAsFeedItem } from '../utils/reviewFeedItem'
import useDocumentTitle from '../hooks/useDocumentTitle'

const TAB_ITEMS = [
    { key: 'reviews', label: '리뷰' },
    { key: 'diary', label: '들은 기록' },
    { key: 'listenLater', label: '나중에 듣기' },
    { key: 'liked', label: '좋아요한 곡' },
    { key: 'posts', label: '게시글' },
    { key: 'lists', label: '리스트' },
]

// 한 번에 불러오는 활동(리뷰·좋아요한 곡·게시글) 탭. 다이어리·나중에 듣기·리스트는 탭이 직접 불러옴
const ACTIVITY_TABS = ['reviews', 'liked', 'posts']

const GRID = 'grid grid-cols-2 gap-4 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6'

// 좋아요한 곡 그리드
function SongGrid({ items, emptyTitle, emptyDescription, actionLabel, removingId, onRemove }) {
    if (items.length === 0) {
        return <EmptyState title={emptyTitle} description={emptyDescription} actionLabel="음악 찾기" actionTo="/songs" />
    }

    return (
        <ul className={GRID}>
            {items.map((song) => (
                <li key={song.id} className="min-w-0">
                    <CoverCard
                        to={`/songs/${song.itunesTrackId || song.id}`}
                        cover={song.imageUrl?.replace('100x100', '300x300')}
                        title={song.title}
                        artist={song.artist}
                        averageRating={song.averageRating}
                        reviewCount={song.reviewCount || 0}
                    />
                    <Button
                        variant="ghost"
                        className="mt-1 px-2"
                        onClick={() => onRemove(song)}
                        loading={removingId === song.id}
                        aria-label={`${song.title} ${actionLabel}`}
                    >
                        {actionLabel}
                    </Button>
                </li>
            ))}
        </ul>
    )
}

// 예전 설정 탭 주소(?tab=settings, 소셜 연결 복귀 포함)는 프로필 수정 화면으로 연결
export default function ProfilePage() {
    const location = useLocation()
    const [searchParams] = useSearchParams()
    if ((location.state?.tab ?? searchParams.get('tab')) === 'settings') {
        const rest = new URLSearchParams(searchParams)
        rest.delete('tab')
        const query = rest.toString()
        return <Navigate to={`/profile/edit${query ? `?${query}` : ''}`} replace state={{ focus: location.state?.focus }} />
    }
    return <MyProfile />
}

function MyProfile() {
    useDocumentTitle('내 프로필')
    const { user } = useAuth()
    const toast = useToast()
    const [userInfo, setUserInfo] = useState({ id: user?.id ?? null, username: '', bio: '', listenCount: null, email: null, emailVerified: false, hasPassword: true, linkedProviders: [] })
    const [followCounts, setFollowCounts] = useState({ followerCount: null, followingCount: null })
    const [followDialog, setFollowDialog] = useState(null)
    const [loading, setLoading] = useState(true)
    const [infoError, setInfoError] = useState(false)
    const [activityLoading, setActivityLoading] = useState(true)
    const [tabErrors, setTabErrors] = useState({ reviews: '', posts: '', liked: '' })
    const location = useLocation()
    const [searchParams, setSearchParams] = useSearchParams()
    const navigate = useNavigate()
    const requestedTab = searchParams.get('tab') ?? location.state?.tab
    const activeTab = TAB_ITEMS.some((item) => item.key === requestedTab) ? requestedTab : 'reviews'
    const changeTab = (next) => {
        setSearchParams(next === 'reviews' ? {} : { tab: next }, { replace: true })
    }
    const [myReviews, setMyReviews] = useState([])
    const [myPosts, setMyPosts] = useState([])
    const [likedSongs, setLikedSongs] = useState([])
    const [removingSongId, setRemovingSongId] = useState(null)
    const panelRef = useRef(null)
    const mountedRef = useRef(true)

    const fetchFollowCounts = useCallback((id) => {
        if (!id) return
        api.get(`/api/users/${id}`)
            .then((profile) => {
                if (mountedRef.current) setFollowCounts({ followerCount: profile.data.followerCount, followingCount: profile.data.followingCount })
            })
            .catch((countError) => logError('팔로우 수를 불러오지 못했습니다.', countError))
    }, [])

    const fetchUserInfo = useCallback(async () => {
        setInfoError(false)
        // 세션의 user.id를 이미 알고 있으면 공개 프로필 팔로우 수를 /api/users/me와 병렬 조회
        if (user?.id) fetchFollowCounts(user.id)
        try {
            const response = await api.get('/api/users/me')
            if (!mountedRef.current) return
            setUserInfo({
                id: response.data.id,
                username: response.data.username,
                avatarPath: response.data.avatarPath || null,
                bio: response.data.bio || '',
                listenCount: response.data.listenCount ?? null,
                email: response.data.email || null,
                emailVerified: Boolean(response.data.emailVerified),
                hasPassword: response.data.hasPassword !== false,
                linkedProviders: response.data.linkedProviders || [],
            })
            if (!user?.id || user.id !== response.data.id) {
                fetchFollowCounts(response.data.id)
            }
        } catch (error) {
            logError('내 정보를 불러오지 못했습니다.', error)
            if (mountedRef.current) setInfoError(true)
        } finally {
            if (mountedRef.current) setLoading(false)
        }
    }, [user?.id, fetchFollowCounts])

    const fetchMyActivity = async () => {
        setActivityLoading(true)
        setTabErrors({ reviews: '', posts: '', liked: '' })
        // 세 묶음을 독립 처리해 한 API 실패가 다른 활동 탭 통계·목록을 가리지 않음
        const [reviewsResult, postsResult, likedResult] = await Promise.allSettled([
            api.get('/api/users/me/reviews'),
            api.get('/api/users/me/posts'),
            api.get('/api/users/me/liked-songs'),
        ])
        if (!mountedRef.current) return
        const nextErrors = { reviews: '', posts: '', liked: '' }
        if (reviewsResult.status === 'fulfilled') setMyReviews(reviewsResult.value.data)
        else { logError('내 리뷰를 불러오지 못했습니다.', reviewsResult.reason); nextErrors.reviews = '리뷰를 불러오지 못했습니다.' }
        if (postsResult.status === 'fulfilled') setMyPosts(postsResult.value.data)
        else { logError('내 게시글을 불러오지 못했습니다.', postsResult.reason); nextErrors.posts = '게시글을 불러오지 못했습니다.' }
        if (likedResult.status === 'fulfilled') setLikedSongs(likedResult.value.data)
        else { logError('좋아요한 곡을 불러오지 못했습니다.', likedResult.reason); nextErrors.liked = '좋아요한 곡을 불러오지 못했습니다.' }
        setTabErrors(nextErrors)
        setActivityLoading(false)
    }

    useEffect(() => {
        mountedRef.current = true
        fetchUserInfo()
        fetchMyActivity()
        return () => { mountedRef.current = false }
    }, [fetchUserInfo])

    const handleRemoveLiked = async (song) => {
        setRemovingSongId(song.id)
        try {
            await api.post(`/api/songs/${song.id}/like`)
            setLikedSongs((current) => current.filter((item) => item.id !== song.id))
            // 누른 버튼이 사라지므로 목록 영역으로 포커스 이동
            panelRef.current?.focus()
            toast('좋아요를 취소했습니다.', {
                action: {
                    label: '되돌리기',
                    onClick: async () => {
                        try {
                            await api.post(`/api/songs/${song.id}/like`)
                            if (mountedRef.current) {
                                setLikedSongs((current) => (current.some((item) => item.id === song.id) ? current : [song, ...current]))
                            }
                        } catch (undoError) {
                            logError('좋아요 복구에 실패했습니다.', undoError)
                            toast('좋아요를 되돌리지 못했습니다.', { tone: 'error' })
                        }
                    },
                },
            })
        } catch (error) {
            logError('곡 활동을 변경하지 못했습니다.', error)
            setTabErrors((prev) => ({ ...prev, liked: '곡 상태를 변경하지 못했습니다. 잠시 후 다시 시도해 주세요.' }))
        } finally {
            setRemovingSongId(null)
        }
    }

    // 다이어리 기록을 지우면 통계의 들은 기록 수를 맞추고, 사라진 버튼 대신 목록 영역으로 포커스를 옮김
    const handleDiaryRemoved = () => {
        setUserInfo((current) => ({ ...current, listenCount: current.listenCount == null ? null : Math.max(0, current.listenCount - 1) }))
        panelRef.current?.focus()
    }

    const openEmailSettings = () => navigate('/profile/edit', { state: { focus: 'email' } })

    if (loading) {
        return (
            <div aria-busy="true">
                <ProfileHeaderSkeleton />
                <div className={`${PROFILE_CONTAINER} pb-16 pt-8`}>
                    <Skeleton height={300} borderRadius={8} />
                </div>
            </div>
        )
    }

    if (infoError) {
        return (
            <div className={`${PROFILE_CONTAINER} pb-16 pt-10`}>
                <EmptyState
                    titleAs="h1"
                    role="alert"
                    title="프로필을 불러오지 못했습니다"
                    description="네트워크 상태를 확인하고 다시 시도해 주세요."
                    actionLabel="다시 시도"
                    onAction={() => { setLoading(true); fetchUserInfo() }}
                />
            </div>
        )
    }

    const statCount = (key, items) => (!activityLoading && !tabErrors[key] ? items.length : null)
    const activeTabError = tabErrors[activeTab] || ''
    const stats = [
        { label: '리뷰', value: statCount('reviews', myReviews) },
        { label: '좋아요한 곡', value: statCount('liked', likedSongs) },
        { label: '들은 기록', value: userInfo.listenCount },
        { label: '게시글', value: statCount('posts', myPosts) },
    ]

    return (
        <>
            <ProfileHeader
                username={userInfo.username}
                avatarPath={userInfo.avatarPath}
                onAvatarChanged={(avatarPath) => setUserInfo((current) => ({ ...current, avatarPath }))}
                bio={userInfo.bio}
                {...followCounts}
                onOpenFollow={setFollowDialog}
                stats={stats}
                action={(
                    <div className="flex gap-2">
                        <Button variant="secondary" className="h-12 flex-1" to="/profile/edit" state={{ focus: 'bio' }}>프로필 수정</Button>
                        <Button variant="secondary" className="h-12" to="/welcome/3" state={{ returnTo: '/profile' }}>선호 장르 바꾸기</Button>
                    </div>
                )}
            />
            {/* 머리 띠 아래 본문. 첫 구역이 mt-6을 가져 띠와 32px 간격 */}
            <div className={`${PROFILE_CONTAINER} pb-8 pt-2 md:pb-16`}>
            <EmailVerifyBanner
                email={userInfo.email}
                verified={userInfo.emailVerified}
                onRegister={openEmailSettings}
                className="mt-6"
            />

            <ProfilePicks userId={userInfo.id} editable />

            <RecentActivity userId={userInfo.id} />

            <Tabs className="mt-6" label="내 활동" idBase="my-activity" value={activeTab} onChange={changeTab} items={TAB_ITEMS} />

            <div key={activeTab} {...tabPanelProps('my-activity', activeTab)} ref={panelRef} tabIndex={-1} className="mb-tab-panel mt-6 outline-none">
                {ACTIVITY_TABS.includes(activeTab) && activeTabError && (
                    <div className="mb-4 flex items-center gap-2">
                        <ErrorNotice>{activeTabError}</ErrorNotice>
                        <Button variant="ghost" className="h-11 px-3" onClick={fetchMyActivity}>다시 불러오기</Button>
                    </div>
                )}

                {ACTIVITY_TABS.includes(activeTab) && activityLoading && (
                    <div className="space-y-3" aria-busy="true">
                        <Skeleton height={140} borderRadius={8} count={2} />
                    </div>
                )}

                {activeTab === 'reviews' && !activityLoading && (
                    myReviews.length > 0 ? (
                        <>
                        <RatingSummaryCard url="/api/users/me/rating-stats" className="mb-4" />
                        <FeedList>
                            {myReviews.map((review) => (
                                <li key={review.id}><FeedItem item={reviewAsFeedItem(review)} /></li>
                            ))}
                        </FeedList>
                        </>
                    ) : (
                        <EmptyState title="작성한 리뷰가 없습니다" description="곡을 찾아 첫 평점과 리뷰를 남겨 보세요." actionLabel="음악 찾기" actionTo="/songs" />
                    )
                )}

                {activeTab === 'liked' && !activityLoading && (
                    <SongGrid
                        items={likedSongs}
                        emptyTitle="좋아요한 곡이 없습니다"
                        emptyDescription="마음에 드는 곡에 좋아요를 눌러 보세요."
                        actionLabel="좋아요 취소"
                        removingId={removingSongId}
                        onRemove={handleRemoveLiked}
                    />
                )}

                {activeTab === 'posts' && !activityLoading && (
                    <PostRows
                        posts={myPosts}
                        empty={<EmptyState title="작성한 게시글이 없습니다" description="커뮤니티에 첫 글을 남겨 보세요." actionLabel="글쓰기" actionTo="/board/write" />}
                    />
                )}

                {activeTab === 'diary' && <DiaryTab userId={userInfo.id} mine onRemoved={handleDiaryRemoved} />}

                {activeTab === 'listenLater' && <ListenLaterTab userId={userInfo.id} mine onRemoved={() => panelRef.current?.focus()} />}

                {activeTab === 'lists' && <UserLists userId={userInfo.id} mine />}

            </div>

            {followDialog && (
                <FollowListDialog
                    userId={userInfo.id}
                    username={userInfo.username}
                    initialTab={followDialog}
                    mine
                    onMyFollowingChange={(delta) => setFollowCounts((current) => ({ ...current, followingCount: Math.max(0, (current.followingCount ?? 0) + delta) }))}
                    onClose={() => setFollowDialog(null)}
                />
            )}
            </div>
        </>
    )
}
