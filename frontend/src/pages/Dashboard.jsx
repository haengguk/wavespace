import { useEffect, useRef, useState } from 'react'
import EmailVerifyBanner from '../components/auth/EmailVerifyBanner'
import AllFeed from '../components/home/AllFeed'
import { FeedSkeleton } from '../components/home/FeedList'
import FriendsFeed from '../components/home/FriendsFeed'
import HomeHead from '../components/home/HomeHead'
import HomeQuickRate from '../components/home/HomeQuickRate'
import HomeSidebar from '../components/home/HomeSidebar'
import NewReleases from '../components/home/NewReleases'
import PopularSongs from '../components/home/PopularSongs'
import ShortcutNav from '../components/layout/ShortcutNav'
import { Tabs, tabPanelProps } from '../components/ui'
import { useAuth } from '../context/authState'
import { useApiData } from '../hooks/useApiData'
import useDocumentTitle from '../hooks/useDocumentTitle'
import useFeaturedSongs from '../hooks/useFeaturedSongs'
import useMediaQuery from '../hooks/useMediaQuery'
import useNextDig from '../hooks/useNextDig'
import useWeeklySummary from '../hooks/useWeeklySummary'
import { REVIEW_SAVED_EVENT } from '../utils/reviewEvents'
import { isOperator } from '../utils/userName'

const ME_URL = '/api/users/me'
const POPULAR_SONG_COUNT = 6
// 머리의 디깅과 사이드바가 옆 칸에 서는 폭(grid lg 열과 같은 기준)
const SIDE_BY_SIDE_QUERY = '(min-width: 1024px)'
// 하단 탭에 없어 햄버거 메뉴로만 가던 화면. 리뷰 화면의 기본은 최신순이라 인기순 주소로
const SHORTCUTS = [
    { to: '/reviews?order=popular', label: '인기 리뷰' },
    { to: '/community', label: '커뮤니티' },
    { to: '/lists', label: '리스트' },
]
const HOME_TAB_KEY = 'wavespace_home_tab'
const HOME_TABS = [
    { key: 'friends', label: '팔로잉' },
    { key: 'all', label: '전체' },
]

// 1024px부터 타임라인을 따라 내려오는 오른쪽 칸. 화면보다 길면 끝까지 보인 뒤 멈추도록 위쪽 기준을 칸 높이만큼 당기고,
// 키보드로 들어온 동안은 화면 위로 밀려난 링크까지 닿도록 고정 해제
const ASIDE_STICKY = 'lg:sticky lg:top-[min(5rem,calc(100dvh-var(--home-aside-h,0px)-var(--mb-player-h)-1.5rem))] lg:self-start lg:has-[:focus-visible]:static'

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
    // 머리 색과 첫 화면을 함께 정하므로 여기서 받음
    const dig = useWeeklySummary(user?.id)
    const nextDig = useNextDig(user?.id, dig.state === 'ready' && dig.data?.status === 'DONE')
    const popular = useFeaturedSongs(POPULAR_SONG_COUNT)
    // 기본 탭을 정하려면 내 팔로잉 수가 필요함. AuthContext의 user.id로 /api/users/me와 병렬 조회
    const profileUserId = user?.id ?? me.data?.id ?? null
    const profile = useApiData(profileUserId ? `/api/users/${profileUserId}` : null)
    const [chosen, setChosen] = useState(readStoredTab)
    // 작성기나 상단 바 + 단추로 평가를 남기면 올라가는 값. 타임라인이 첫 페이지를 다시 받아 방금 쓴 리뷰 표시
    const [feedVersion, setFeedVersion] = useState(0)
    const asideRef = useRef(null)

    // 목록이 늦게 오거나 비면 칸 높이가 바뀌므로 계속 잼
    useEffect(() => {
        const node = asideRef.current
        const observer = new ResizeObserver(() => node.style.setProperty('--home-aside-h', `${node.offsetHeight}px`))
        observer.observe(node)
        return () => observer.disconnect()
    }, [])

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

    // 내 정보를 기다리면 안내가 늦게 끼어들어 아래가 밀리므로 세션 값으로 먼저 그림.
    // 세션의 주소는 설정에서 바꾼 직후 낡을 수 있어 받은 값 우선, 인증은 어느 쪽이든 마쳤으면 숨김
    const account = me.data ?? user
    const emailVerified = Boolean(me.data?.emailVerified || user?.emailVerified)

    const handleChange = (key) => {
        setChosen(key)
        storeTab(key)
    }

    return (
        <>
            <HomeHead user={user} dig={dig} nextDig={nextDig} popular={popular} compact={!sideBySide} />

            <div className="mx-auto max-w-[1200px] px-5 pb-8 md:px-10 md:pb-16">
                {account?.emailVerified != null && !isOperator(user) && (
                    <EmailVerifyBanner email={account.email} verified={emailVerified} className="mt-5 md:mt-8" />
                )}

                <ShortcutNav label="홈 바로가기" items={SHORTCUTS} className="mt-6 md:mt-8" />
                <PopularSongs popular={popular} className="mt-7 md:mt-8 lg:mt-14" />
                <HomeQuickRate
                    userId={user?.id}
                    genres={me.state === 'loading' ? null : me.data?.preferredGenres ?? []}
                    popular={popular}
                    className="mt-10 md:mt-14"
                />
                <NewReleases className="mt-10 md:mt-14" />

                <div className="mt-10 grid grid-cols-1 gap-12 md:mt-14 lg:grid-cols-[minmax(0,1fr)_300px] lg:gap-10 xl:grid-cols-[minmax(0,1fr)_340px] xl:gap-16">
                    <div className="min-w-0">
                        <div className="mb-3 flex min-h-10 items-center justify-between gap-3">
                            <h2 className="text-headline-sm font-bold tracking-[-0.02em] text-mb-text">타임라인</h2>
                            <Tabs
                                variant="segment"
                                label="타임라인 보기"
                                idBase="home-feed"
                                value={tab}
                                onChange={handleChange}
                                items={HOME_TABS}
                            />
                        </div>

                        <div key={tab ?? 'waiting'} {...tabPanelProps('home-feed', tab ?? 'all')} className="mb-tab-panel">
                            {waiting && <FeedSkeleton />}
                            {tab === 'friends' && <FriendsFeed followingCount={followingCount} refreshKey={feedVersion} />}
                            {tab === 'all' && <AllFeed refreshKey={feedVersion} />}
                        </div>
                    </div>

                    <aside ref={asideRef} aria-label="둘러보기" className={ASIDE_STICKY}>
                        <HomeSidebar lazy={!sideBySide} />
                    </aside>
                </div>
            </div>
        </>
    )
}
