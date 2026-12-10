import { useEffect, useState } from 'react'
import EmailVerifyBanner from '../components/auth/EmailVerifyBanner'
import AllFeed from '../components/home/AllFeed'
import FriendsFeed from '../components/home/FriendsFeed'
import HomeComposer from '../components/home/HomeComposer'
import HomeSidebar, { DigEntry } from '../components/home/HomeSidebar'
import { Skeleton, Tabs, tabPanelProps } from '../components/ui'
import { useAuth } from '../context/authState'
import { useApiData } from '../hooks/useApiData'
import useDocumentTitle from '../hooks/useDocumentTitle'
import useMediaQuery from '../hooks/useMediaQuery'
import { REVIEW_SAVED_EVENT } from '../utils/reviewEvents'

const ME_URL = '/api/users/me'
// 사이드바가 피드 옆 첫 화면에 서는 폭(grid lg 열과 같은 기준)
const SIDE_BY_SIDE_QUERY = '(min-width: 1024px)'
const HOME_TAB_KEY = 'wavespace_home_tab'
const HOME_TABS = [
    { key: 'friends', label: '팔로잉' },
    { key: 'all', label: '전체' },
]

const readStoredTab = () => {
    try {
        const raw = localStorage.getItem(HOME_TAB_KEY)
        // '인기' 탭 시절 저장값은 같은 자리의 '전체'로 이전
        const stored = raw === 'popular' ? 'all' : raw
        return HOME_TABS.some((tab) => tab.key === stored) ? stored : null
    } catch {
        return null
    }
}

const storeTab = (key) => {
    try {
        localStorage.setItem(HOME_TAB_KEY, key)
    } catch {
        // 저장하지 못해도 이번 방문의 선택은 유지
    }
}

export default function Dashboard() {
    useDocumentTitle(null)
    const { user } = useAuth()
    const sideBySide = useMediaQuery(SIDE_BY_SIDE_QUERY)
    const me = useApiData(ME_URL)
    // 기본 탭을 정하려면 내 팔로잉 수가 필요함. AuthContext의 user.id로 /api/users/me와 병렬 조회
    const profileUserId = user?.id ?? me.data?.id ?? null
    const profile = useApiData(profileUserId ? `/api/users/${profileUserId}` : null)
    const [chosen, setChosen] = useState(readStoredTab)
    // 작성기나 상단 바 + 단추로 평가를 남기면 올라가는 값. 타임라인이 첫 페이지를 다시 받아 방금 쓴 리뷰 표시
    const [feedVersion, setFeedVersion] = useState(0)

    useEffect(() => {
        const bump = () => setFeedVersion((version) => version + 1)
        window.addEventListener(REVIEW_SAVED_EVENT, bump)
        return () => window.removeEventListener(REVIEW_SAVED_EVENT, bump)
    }, [])

    const followingCount = profile.state === 'ready' ? profile.data.followingCount : null
    // 저장된 선택이 없을 때만 팔로잉 수를 기다림. 나를 못 불러오면 전체 탭.
    const waiting = chosen == null && me.state !== 'error' && profile.state === 'loading'
    let tab = chosen
    if (tab == null && !waiting) tab = followingCount > 0 ? 'friends' : 'all'

    const handleChange = (key) => {
        setChosen(key)
        storeTab(key)
    }

    return (
        <div className="mx-auto max-w-[1200px] px-4 pb-8 pt-4 md:px-6 md:pb-16 md:pt-6">
            {me.state === 'ready' && (
                <EmailVerifyBanner email={me.data.email} verified={Boolean(me.data.emailVerified)} className="mb-4 md:mb-6" />
            )}
            <h1 className="sr-only">{user?.username}님의 홈</h1>

            <div className="grid grid-cols-1 gap-6 md:gap-8 lg:grid-cols-[minmax(0,1fr)_340px]">
                <div className="min-w-0">
                    <HomeComposer username={user?.username} avatarPath={user?.avatarPath} />

                    {/* 좁은 화면은 사이드바가 피드 아래로 내려가므로 디깅 진입만 피드 위로. 같은 카드를 두 번 그리지 않음 */}
                    {!sideBySide && (
                        <div className="mt-4">
                            <DigEntry />
                        </div>
                    )}

                    <div className="mt-5 flex items-center justify-between gap-3 md:mt-8">
                        <h2 className="text-xl font-semibold text-mb-text">타임라인</h2>
                        <Tabs
                            variant="segment"
                            label="타임라인 보기"
                            idBase="home-feed"
                            value={tab}
                            onChange={handleChange}
                            items={HOME_TABS}
                        />
                    </div>

                    <div key={tab ?? 'waiting'} {...tabPanelProps('home-feed', tab ?? 'all')} className="mb-tab-panel mt-4">
                        {waiting && <Skeleton height={176} borderRadius={8} count={2} className="mb-3" />}
                        {tab === 'friends' && <FriendsFeed followingCount={followingCount} refreshKey={feedVersion} />}
                        {tab === 'all' && <AllFeed refreshKey={feedVersion} />}
                    </div>
                </div>

                <aside aria-label="둘러보기">
                    <HomeSidebar showDig={sideBySide} lazy={!sideBySide} />
                </aside>
            </div>
        </div>
    )
}
