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

const TAB_CLASS = (active) =>
    `mb-nav-tab flex h-14 min-w-0 flex-col items-center justify-center gap-0.5 px-1 text-sm font-semibold leading-none transition-colors focus-visible:outline-offset-[-2px] ${active ? 'text-mb-accent-text' : 'text-mb-text-2 hover:text-mb-text'}`

// 모바일(<md) 엄지 영역 고정 5탭 내비게이션(콘텐츠 56px + safe-area). 온보딩·글쓰기·이메일 인증 대기·비로그인 첫 화면에서는 숨김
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

    const rateClass = 'mb-nav-tab flex h-14 min-w-0 flex-col items-center justify-center gap-0.5 px-1 text-sm font-semibold leading-none text-mb-accent-text focus-visible:outline-offset-[-2px]'
    const rateLabel = (
        <>
            <span className="mb-nav-icon flex h-6 w-6 items-center justify-center rounded-full bg-mb-accent text-mb-accent-ink">
                <Plus className="h-4 w-4" strokeWidth={2.5} aria-hidden="true" />
            </span>
            <span>평가</span>
        </>
    )

    return (
        <nav
            aria-label="하단 메뉴"
            className="fixed inset-x-0 bottom-0 z-40 mb-glass border-t border-mb-border pb-[env(safe-area-inset-bottom)] lg:hidden"
        >
            <div className="mx-auto grid max-w-[1200px] grid-cols-5">
                <Link to="/" aria-current={homeActive ? 'page' : undefined} className={TAB_CLASS(homeActive)}>
                    <Home className="mb-nav-icon h-5 w-5" aria-hidden="true" />
                    <span>홈</span>
                </Link>
                <Link to="/songs" aria-current={currentMark(musicActive, pathname, '/songs')} className={TAB_CLASS(musicActive)}>
                    {/* 돋보기는 상단 검색 팔레트 몫이라 둘러보기 화면은 나침반 */}
                    <Compass className="mb-nav-icon h-5 w-5" aria-hidden="true" />
                    <span>음악</span>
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
                    <span>커뮤니티</span>
                </Link>
                <Link
                    to={member ? '/profile' : '/login'}
                    aria-current={currentMark(meActive, pathname, '/profile')}
                    className={TAB_CLASS(meActive)}
                >
                    <User className="mb-nav-icon h-5 w-5" aria-hidden="true" />
                    <span>{member ? '나' : '로그인'}</span>
                </Link>
            </div>
        </nav>
    )
}
