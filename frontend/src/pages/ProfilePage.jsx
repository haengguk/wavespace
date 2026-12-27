import { useCallback, useEffect, useRef, useState } from 'react'
import { Navigate, useLocation, useNavigate, useSearchParams } from 'react-router-dom'
import { Heart, Music, Pencil, Settings } from 'lucide-react'
import api from '../api/axios'
import { useAuth } from '../context/authState'
import { useToast } from '../context/toastState'
import EmailVerifyBanner from '../components/auth/EmailVerifyBanner'
import FeedItem from '../components/home/FeedItem'
import FeedList, { FeedSkeleton } from '../components/home/FeedList'
import FollowListDialog from '../components/follow/FollowListDialog'
import RecentActivity from '../components/follow/RecentActivity'
import NewListLink from '../components/lists/NewListLink'
import UserLists from '../components/lists/UserLists'
import DiaryTab from '../components/profile/DiaryTab'
import ListenLaterTab from '../components/profile/ListenLaterTab'
import PostRows from '../components/profile/PostRows'
import ProfileBody from '../components/profile/ProfileBody'
import ProfileHeader, { ProfileHeaderSkeleton } from '../components/profile/ProfileHeader'
import { PROFILE_CONTAINER, PROFILE_COVER_GRID, PROFILE_FLUSH_FEED } from '../components/profile/profileLayout'
import ProfilePicks from '../components/profile/ProfilePicks'
import ProfileRating from '../components/profile/ProfileRating'
import { CoverTabSkeleton, ProfileBodySkeleton, RowTabSkeleton } from '../components/profile/ProfileSkeletons'
import useProfilePicks from '../components/profile/useProfilePicks'
import useProfileTab from '../components/profile/useProfileTab'
import { Button, CoverAction, CoverCard, EmptyState, ErrorNotice, Tabs, tabPanelProps } from '../components/ui'
import { coverAt } from '../utils/coverUrl'
import { fadeItem, slideItems } from '../utils/listMotion'
import { logError } from '../utils/logError'
import { isOperator } from '../utils/userName'
import { reviewAsFeedItem } from '../utils/reviewFeedItem'
import { hasReviewText } from '../utils/reviewText'
import { isCanceled } from '../hooks/useApiData'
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

function FilledHeart({ className = '', ...rest }) {
    return <Heart className={`${className} fill-current`} {...rest} />
}

function LikedSongs({ items, removingId, onRemove, gridRef }) {
    if (items.length === 0) {
        return <EmptyState title="좋아요한 곡이 없습니다" description="마음에 드는 곡에 좋아요를 눌러 보세요." actionLabel="음악 찾기" actionTo="/songs" />
    }

    return (
        <ul ref={gridRef} className={PROFILE_COVER_GRID}>
            {items.map((song) => (
                <li key={song.id} className="min-w-0">
                    <CoverCard
                        to={`/songs/${song.itunesTrackId || song.id}`}
                        cover={coverAt(song.imageUrl, 300)}
                        title={song.title}
                        artist={song.artist}
                        averageRating={song.averageRating}
                        reviewCount={song.reviewCount || 0}
                        action={(
                            <CoverAction
                                icon={FilledHeart}
                                label={`${song.title} 좋아요 취소`}
                                tooltip="좋아요 취소"
                                loading={removingId === song.id}
                                onClick={(event) => onRemove(song, event.currentTarget.closest('li'))}
                            />
                        )}
                    />
                </li>
            ))}
        </ul>
    )
}

// 예전 설정 탭 주소(?tab=settings, 소셜 연결 복귀 포함)는 계정 설정 화면으로 연결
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
    const [userInfo, setUserInfo] = useState({ id: user?.id ?? null, username: '', bio: '', listenCount: null, listenLaterCount: null, listCount: null, email: null, emailVerified: false, hasPassword: true, linkedProviders: [] })
    const [followCounts, setFollowCounts] = useState({ followerCount: null, followingCount: null })
    const [followDialog, setFollowDialog] = useState(null)
    const [loading, setLoading] = useState(true)
    const [infoError, setInfoError] = useState(false)
    const [activityLoading, setActivityLoading] = useState(true)
    const [tabErrors, setTabErrors] = useState({ reviews: '', posts: '', liked: '' })
    const navigate = useNavigate()
    const { tab: activeTab, changeTab, tabsRef } = useProfileTab(TAB_ITEMS)
    const picks = useProfilePicks(userInfo.id)
    const [myReviews, setMyReviews] = useState([])
    const [myPosts, setMyPosts] = useState([])
    const [likedSongs, setLikedSongs] = useState([])
    const likedGridRef = useRef(null)
    const [removingSongId, setRemovingSongId] = useState(null)
    const panelRef = useRef(null)
    const mountedRef = useRef(true)
    // 화면을 떠날 때 진행 중인 조회를 취소하는 신호
    const signalRef = useRef(null)

    const fetchFollowCounts = useCallback((id) => {
        if (!id) return
        const signal = signalRef.current
        api.get(`/api/users/${id}`, { signal })
            .then((profile) => {
                if (!signal?.aborted) setFollowCounts({ followerCount: profile.data.followerCount, followingCount: profile.data.followingCount })
            })
            .catch((countError) => {
                if (!isCanceled(countError, signal)) logError('팔로우 수를 불러오지 못했습니다.', countError)
            })
    }, [])

    const fetchUserInfo = useCallback(async () => {
        const signal = signalRef.current
        setInfoError(false)
        // 세션의 user.id를 이미 알고 있으면 공개 프로필 팔로우 수를 /api/users/me와 병렬 조회
        if (user?.id) fetchFollowCounts(user.id)
        try {
            const response = await api.get('/api/users/me', { signal })
            if (signal?.aborted) return
            setUserInfo({
                id: response.data.id,
                username: response.data.username,
                avatarPath: response.data.avatarPath || null,
                bio: response.data.bio || '',
                listenCount: response.data.listenCount ?? null,
                listenLaterCount: response.data.listenLaterCount ?? null,
                listCount: response.data.listCount ?? null,
                email: response.data.email || null,
                emailVerified: Boolean(response.data.emailVerified),
                hasPassword: response.data.hasPassword !== false,
                linkedProviders: response.data.linkedProviders || [],
            })
            if (!user?.id || user.id !== response.data.id) {
                fetchFollowCounts(response.data.id)
            }
        } catch (error) {
            if (isCanceled(error, signal)) return
            logError('내 정보를 불러오지 못했습니다.', error)
            setInfoError(true)
        } finally {
            if (!signal?.aborted) setLoading(false)
        }
    }, [user?.id, fetchFollowCounts])

    const fetchMyActivity = async () => {
        const signal = signalRef.current
        setActivityLoading(true)
        setTabErrors({ reviews: '', posts: '', liked: '' })
        // 세 묶음을 독립 처리해 한 API 실패가 다른 활동 탭 통계·목록을 가리지 않음
        const [reviewsResult, postsResult, likedResult] = await Promise.allSettled([
            api.get('/api/users/me/reviews', { signal }),
            api.get('/api/users/me/posts', { signal }),
            api.get('/api/users/me/liked-songs', { signal }),
        ])
        if (signal?.aborted) return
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
        const controller = new AbortController()
        signalRef.current = controller.signal
        mountedRef.current = true
        fetchUserInfo()
        fetchMyActivity()
        return () => {
            mountedRef.current = false
            controller.abort()
        }
    }, [fetchUserInfo])

    const handleRemoveLiked = async (song, cell) => {
        setRemovingSongId(song.id)
        try {
            await api.post(`/api/songs/${song.id}/like`)
            await fadeItem(cell)
            slideItems(likedGridRef.current, () => setLikedSongs((current) => current.filter((item) => item.id !== song.id)))
            // 누른 버튼이 사라지므로 목록 영역으로 포커스 이동
            panelRef.current?.focus()
            toast('좋아요를 취소했습니다.', {
                action: {
                    label: '되돌리기',
                    onClick: async () => {
                        try {
                            await api.post(`/api/songs/${song.id}/like`)
                            if (mountedRef.current) {
                                slideItems(likedGridRef.current, () => setLikedSongs((current) => (current.some((item) => item.id === song.id) ? current : [song, ...current])))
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

    // 목록에서 빼거나 되돌리면 탭 라벨의 개수도 맞춤
    const adjustCount = (key, delta) => {
        setUserInfo((current) => ({ ...current, [key]: current[key] == null ? null : Math.max(0, current[key] + delta) }))
    }

    // 누른 버튼이 사라지므로 목록 영역으로 포커스 이동
    const handleDiaryRemoved = () => {
        adjustCount('listenCount', -1)
        panelRef.current?.focus()
    }

    const handleListenLaterRemoved = () => {
        adjustCount('listenLaterCount', -1)
        panelRef.current?.focus()
    }

    const openEmailSettings = () => navigate('/profile/edit', { state: { focus: 'email' } })

    if (loading) {
        return (
            <div aria-busy="true">
                <ProfileHeaderSkeleton cover={picks.cover} />
                <div className={`${PROFILE_CONTAINER} pb-16 pt-8 md:pt-10`}>
                    <ProfileBodySkeleton />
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
    // 평가 수는 별점만 남긴 것까지, 리뷰 탭은 글(제목·본문)이 있는 것만
    const writtenReviews = myReviews.filter(hasReviewText)
    const activeTabError = tabErrors[activeTab] || ''
    const stats = [
        { key: 'ratings', label: '평가', value: statCount('reviews', myReviews), to: `/users/${user?.id ?? userInfo.id}/history` },
        { key: 'followers', label: '팔로워', value: followCounts.followerCount, onClick: () => setFollowDialog('followers') },
        { key: 'following', label: '팔로잉', value: followCounts.followingCount, onClick: () => setFollowDialog('following') },
    ]
    const settings = [
        { key: 'bio', label: '소개 수정', icon: Pencil, onSelect: () => navigate('/profile/edit', { state: { focus: 'bio' } }) },
        { key: 'genres', label: '선호 장르 바꾸기', icon: Music, onSelect: () => navigate('/welcome/genres', { state: { returnTo: '/profile' } }) },
        { key: 'account', label: '계정 설정', icon: Settings, onSelect: () => navigate('/profile/edit') },
    ]
    const tabCounts = {
        reviews: statCount('reviews', writtenReviews),
        diary: userInfo.listenCount,
        listenLater: userInfo.listenLaterCount,
        liked: statCount('liked', likedSongs),
        posts: statCount('posts', myPosts),
        lists: userInfo.listCount,
    }

    return (
        <>
            <ProfileHeader
                cover={picks.cover}
                username={userInfo.username}
                avatarPath={userInfo.avatarPath}
                operator={isOperator(user)}
                onAvatarChanged={(avatarPath) => setUserInfo((current) => ({ ...current, avatarPath }))}
                bio={userInfo.bio}
                stats={stats}
                settings={settings}
            />
            <ProfileBody
                banner={!isOperator(user) && (
                    <EmailVerifyBanner
                        email={userInfo.email}
                        verified={userInfo.emailVerified}
                        onRegister={openEmailSettings}
                        className="mb-8 md:mb-10"
                    />
                )}
                intro={(
                    <>
                        <ProfilePicks picks={picks} editable />
                        <RecentActivity userId={userInfo.id} />
                    </>
                )}
                aside={<ProfileRating url="/api/users/me/rating-stats" />}
            >
                {/* 탭 줄 오른쪽 끝의 링크까지 밑선이 이어지도록 같은 선을 한 칸 더 */}
                <div ref={tabsRef} className="flex scroll-mt-20">
                    <Tabs className="min-w-0 flex-1" label="내 활동" idBase="my-activity" value={activeTab} onChange={changeTab} items={TAB_ITEMS.map((item) => ({ ...item, count: tabCounts[item.key] }))} />
                    {activeTab === 'lists' && (
                        <div className="hidden shrink-0 items-center border-b border-mb-border md:flex"><NewListLink /></div>
                    )}
                </div>

                <div key={activeTab} {...tabPanelProps('my-activity', activeTab)} ref={panelRef} tabIndex={-1} className="mb-tab-panel mt-6 outline-none">
                    {ACTIVITY_TABS.includes(activeTab) && activeTabError && (
                        <div className="mb-4 flex items-center gap-2">
                            <ErrorNotice>{activeTabError}</ErrorNotice>
                            <Button variant="ghost" className="h-11 px-3" onClick={fetchMyActivity}>다시 시도</Button>
                        </div>
                    )}

                    {activeTab === 'reviews' && (
                        activityLoading ? <div className="-mt-6 [&>*]:border-t-0"><FeedSkeleton /></div> : writtenReviews.length > 0 ? (
                            <FeedList className={PROFILE_FLUSH_FEED}>
                                {writtenReviews.map((review) => (
                                    <li key={review.id}><FeedItem item={reviewAsFeedItem(review)} showAuthor={false} /></li>
                                ))}
                            </FeedList>
                        ) : (
                            myReviews.length > 0 ? (
                                <EmptyState title="작성한 리뷰가 없습니다" description="별점만 남긴 평가는 평가 기록에서 볼 수 있습니다. 감상을 더하면 리뷰로 쌓입니다." actionLabel="평가 기록 보기" actionTo={`/users/${user?.id ?? userInfo.id}/history`} />
                            ) : (
                                <EmptyState title="작성한 리뷰가 없습니다" description="곡을 찾아 첫 리뷰를 남겨 보세요." actionLabel="음악 찾기" actionTo="/songs" />
                            )
                        )
                    )}

                    {activeTab === 'liked' && (
                        activityLoading ? <CoverTabSkeleton /> : <LikedSongs gridRef={likedGridRef} items={likedSongs} removingId={removingSongId} onRemove={handleRemoveLiked} />
                    )}

                    {activeTab === 'posts' && (
                        activityLoading ? <div className="-mt-4 [&>*]:border-t-0"><RowTabSkeleton /></div> : (
                            <PostRows
                                posts={myPosts}
                                empty={<EmptyState title="작성한 게시글이 없습니다" description="커뮤니티에 첫 글을 남겨 보세요." actionLabel="글쓰기" actionTo="/board/write" />}
                            />
                        )
                    )}

                    {activeTab === 'diary' && <DiaryTab userId={userInfo.id} mine onRemoved={handleDiaryRemoved} />}

                    {activeTab === 'listenLater' && <ListenLaterTab userId={userInfo.id} mine onRemoved={handleListenLaterRemoved} onRestored={() => adjustCount('listenLaterCount', 1)} />}

                    {activeTab === 'lists' && <UserLists userId={userInfo.id} mine />}
                </div>
            </ProfileBody>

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
        </>
    )
}
