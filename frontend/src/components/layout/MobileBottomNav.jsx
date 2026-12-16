import { useEffect } from 'react'
import { Link, useLocation } from 'react-router-dom'
import { Compass, Home, MessageSquare, Plus, User } from 'lucide-react'
import { useAuth } from '../../context/authState'
import { useToast } from '../../context/toastState'
import { isAuthPath } from '../../utils/authRedirect'
import { showsBrandLanding } from '../../utils/brandLanding'
import { openQuickReview, preloadQuickReview } from '../../utils/quickReview'
import { isSessionUnsettled } from '../../utils/unsettledSession'

// 햄버거 메뉴로 들어간 화면도 가장 가까운 탭을 켜 현재 위치 유지. 리뷰·리스트·공연은 음악, 회원은 커뮤니티
const MUSIC_PREFIXES = ['/songs', '/dig', '/rankings', '/new-releases', '/albums', '/artists', '/reviews', '/lists', '/concerts', '/setlists']
const COMMUNITY_PREFIXES = ['/community', '/board', '/members']

const matchesPrefix = (pathname, prefixes) => prefixes.some((prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`))

// 'page'는 탭을 눌러 가는 바로 그 화면에서만. 같은 구역의 다른 화면은 'true'라 낭독기가 '현재 페이지'로 읽지 않음
const currentMark = (active, pathname, to) => (active ? (pathname === to ? 'page' : 'true') : undefined)

// 둥근 끝에 '커뮤니티'가 닿지 않도록 글자는 12px(본문 메타 하한 14px의 예외)
const TAB_BASE = 'mb-nav-tab relative flex h-[54px] min-w-0 flex-col items-center justify-center gap-1 [@media(max-height:500px)]:h-11 [@media(max-height:500px)]:gap-0.5 rounded-full text-xs font-semibold leading-none focus-visible:outline-offset-[-2px]'
const TAB_CLASS = (active) => `${TAB_BASE} transition-colors ${active ? 'text-mb-accent-text' : 'text-mb-text-2 hover:text-mb-text'}`

// 1024px 미만 엄지 영역의 떠 있는 5탭 알약. 높이 64px(세로 500px 이하는 54px)이고 가장자리 간격과 함께 index.css의 --mb-bottom-nav-h와 같은 값. 온보딩·글쓰기·이메일 인증 대기·비로그인 첫 화면에서는 숨김
export default function MobileBottomNav() {
    const { user, loading, status, retrySession } = useAuth()
    const toast = useToast()
    const location = useLocation()
    const { pathname } = location

    const hidden = Boolean(
        user?.emailVerificationPending
        || isAuthPath(pathname)
        || pathname.startsWith('/welcome')
        || showsBrandLanding(pathname, { user, loading, status })
        || pathname === '/board/write'
        || pathname === '/lists/new'
        || /^\/lists\/\d+\/edit$/.test(pathname),
    )

    useEffect(() => {
        if (hidden) {
            delete document.documentElement.dataset.bottomNav
            return undefined
        }
        document.documentElement.dataset.bottomNav = '1'
        return () => { delete document.documentElement.dataset.bottomNav }
    }, [hidden])

    if (hidden) return null

    // 로그인해 있던 기기에서 세션을 아직 모르는 동안은 회원 탭 이름과 목적지 유지. '나'는 연결 안내 화면으로 이어짐
    const unsettled = isSessionUnsettled({ loading, status })
    const member = Boolean(user) || unsettled
    const retryFirst = () => {
        retrySession()
        toast('로그인 상태를 확인하고 있습니다. 잠시 후 다시 눌러 주세요.')
    }

    const homeActive = pathname === '/'
    const musicActive = matchesPrefix(pathname, MUSIC_PREFIXES)
    const meActive = matchesPrefix(pathname, ['/profile', ...(user ? [`/users/${user.id}`] : [])])
    // 세션을 아직 모르면 내 프로필일 수도 있어 켜지 않음
    const otherProfile = matchesPrefix(pathname, ['/users']) && !meActive && !unsettled
    const communityActive = matchesPrefix(pathname, COMMUNITY_PREFIXES) || otherProfile

    // 가운데 '평가'는 창을 여는 칸이라 바탕이 놓이지 않음
    const activeSlot = [homeActive, musicActive, false, communityActive, meActive].indexOf(true)
    const rateClass = `${TAB_BASE} text-mb-accent-text`
    const rateLabel = (
        <>
            <span className="mb-nav-icon flex h-6 w-6 items-center justify-center rounded-full bg-mb-accent text-mb-accent-ink">
                <Plus className="h-4 w-4" strokeWidth={2.5} aria-hidden="true" />
            </span>
            <span className="mb-nav-label">평가</span>
        </>
    )

    return (
        <nav
            aria-label="하단 메뉴"
            className="mb-bottom-nav fixed inset-x-3 bottom-[var(--mb-dock-gap)] z-40 mx-auto max-w-[480px] rounded-full border border-mb-border p-1 mb-glass lg:hidden"
        >
            <div className="relative grid grid-cols-5">
                {activeSlot >= 0 && (
                    <span
                        aria-hidden="true"
                        className="mb-nav-thumb absolute inset-y-0 left-0 w-1/5 rounded-full bg-mb-surface-2"
                        style={{ transform: `translateX(${activeSlot * 100}%)` }}
                    />
                )}
                <Link to="/" aria-current={homeActive ? 'page' : undefined} className={TAB_CLASS(homeActive)}>
                    <Home className="mb-nav-icon h-5 w-5" aria-hidden="true" />
                    <span className="mb-nav-label">홈</span>
                </Link>
                <Link to="/songs" aria-current={currentMark(musicActive, pathname, '/songs')} className={TAB_CLASS(musicActive)}>
                    {/* 돋보기는 상단 검색 팔레트 몫이라 둘러보기 화면은 나침반 */}
                    <Compass className="mb-nav-icon h-5 w-5" aria-hidden="true" />
                    <span className="mb-nav-label">음악</span>
                </Link>
                {/* 로그인 전에는 창이 아니라 로그인 화면으로 가므로 단추 대신 링크. 로그인하면 보던 화면으로 돌아옴 */}
                {member ? (
                    <button
                        type="button"
                        onClick={user ? openQuickReview : retryFirst}
                        onPointerEnter={preloadQuickReview}
                        onFocus={preloadQuickReview}
                        aria-label="곡·앨범 평가하기"
                        aria-haspopup={user ? 'dialog' : undefined}
                        className={rateClass}
                    >
                        {rateLabel}
                    </button>
                ) : (
                    <Link to="/login" state={{ from: location }} aria-label="로그인하고 평가하기" className={rateClass}>
                        {rateLabel}
                    </Link>
                )}
                <Link to="/community" aria-current={currentMark(communityActive, pathname, '/community')} className={TAB_CLASS(communityActive)}>
                    <MessageSquare className="mb-nav-icon h-5 w-5" aria-hidden="true" />
                    <span className="mb-nav-label">커뮤니티</span>
                </Link>
                <Link
                    to={member ? '/profile' : '/login'}
                    aria-current={currentMark(meActive, pathname, '/profile')}
                    className={TAB_CLASS(meActive)}
                >
                    <User className="mb-nav-icon h-5 w-5" aria-hidden="true" />
                    <span className="mb-nav-label">{member ? '나' : '로그인'}</span>
                </Link>
            </div>
        </nav>
    )
}
