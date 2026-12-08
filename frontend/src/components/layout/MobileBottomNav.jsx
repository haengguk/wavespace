import { useEffect } from 'react'
import { Link, useLocation, useNavigate } from 'react-router-dom'
import { Home, MessageSquare, Plus, Search, User } from 'lucide-react'
import { useAuth } from '../../context/authState'
import { openQuickReview, preloadQuickReview } from '../../utils/quickReview'

const DISCOVER_PREFIXES = ['/songs', '/rankings', '/new-releases', '/albums', '/artists']
const COMMUNITY_PREFIXES = ['/board', '/lists', '/reviews', '/concerts', '/setlists']

const matchesPrefix = (pathname, prefixes) => prefixes.some((prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`))

const TAB_CLASS = (active) =>
    `flex h-[60px] min-w-0 flex-col items-center justify-center gap-0.5 px-1 text-sm font-semibold leading-none transition-colors focus-visible:outline-offset-[-2px] ${active ? 'text-mb-accent-text' : 'text-mb-text-2 hover:text-mb-text'}`

// 모바일(<md) 엄지 영역 고정 5탭 내비게이션. 온보딩·글쓰기·이메일 인증 대기에서는 숨김
export default function MobileBottomNav() {
    const { user } = useAuth()
    const { pathname } = useLocation()
    const navigate = useNavigate()

    const hidden = Boolean(
        user?.emailVerificationPending
        || pathname.startsWith('/welcome')
        || pathname === '/board/write',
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

    const homeActive = pathname === '/'
    const discoverActive = matchesPrefix(pathname, DISCOVER_PREFIXES)
    const communityActive = matchesPrefix(pathname, COMMUNITY_PREFIXES)
    const meActive = pathname === '/profile'
        || pathname.startsWith('/profile/')
        || (Boolean(user) && (pathname === `/users/${user.id}` || pathname.startsWith(`/users/${user.id}/`)))

    const handleRate = () => {
        if (user) openQuickReview()
        else navigate('/login')
    }

    return (
        <nav
            aria-label="하단 메뉴"
            className="fixed inset-x-0 bottom-0 z-40 border-t border-mb-border bg-mb-surface pb-[env(safe-area-inset-bottom)] md:hidden"
        >
            <div className="mx-auto grid max-w-[1200px] grid-cols-5">
                <Link to="/" aria-current={homeActive ? 'page' : undefined} className={TAB_CLASS(homeActive)}>
                    <Home className="h-5 w-5" aria-hidden="true" />
                    <span>홈</span>
                </Link>
                <Link to="/songs" aria-current={discoverActive ? 'page' : undefined} className={TAB_CLASS(discoverActive)}>
                    <Search className="h-5 w-5" aria-hidden="true" />
                    <span>찾기</span>
                </Link>
                <button
                    type="button"
                    onClick={handleRate}
                    onPointerEnter={preloadQuickReview}
                    onFocus={preloadQuickReview}
                    aria-haspopup={user ? 'dialog' : undefined}
                    className="flex h-[60px] min-w-0 flex-col items-center justify-center gap-0.5 px-1 text-sm font-semibold leading-none text-mb-accent-text focus-visible:outline-offset-[-2px]"
                >
                    <span className="flex h-7 w-10 items-center justify-center rounded-full bg-mb-accent text-white">
                        <Plus className="h-5 w-5" strokeWidth={2.25} aria-hidden="true" />
                    </span>
                    <span>평가</span>
                </button>
                <Link to="/board" aria-current={communityActive ? 'page' : undefined} className={TAB_CLASS(communityActive)}>
                    <MessageSquare className="h-5 w-5" aria-hidden="true" />
                    <span>커뮤니티</span>
                </Link>
                <Link
                    to={user ? '/profile' : '/login'}
                    aria-current={meActive ? 'page' : undefined}
                    className={TAB_CLASS(meActive)}
                >
                    <User className="h-5 w-5" aria-hidden="true" />
                    <span>{user ? '나' : '로그인'}</span>
                </Link>
            </div>
        </nav>
    )
}
