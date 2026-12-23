import { lazy, Suspense, useEffect, useRef, useState } from 'react'
import { Link, NavLink, useLocation } from 'react-router-dom'
import { CloudOff, ListMusic, LogOut, Menu, MessageCircle, MessageSquareText, Search, Settings, ShieldCheck, Ticket, User, Users, X } from 'lucide-react'
import { SITE_NAME } from '../../brand'
import { useAuth } from '../../context/authState'
import useUnreadCount from '../../hooks/useUnreadCount'
import useAdminPendingCount from '../../hooks/useAdminPendingCount'
import useModalLayer from '../../hooks/useModalLayer'
import usePageBusy from '../../hooks/usePageBusy'
import { Avatar, Button } from '../ui'
import BrandLogo from './BrandLogo'
import { coverBarStyle, useCoverHeadState } from './coverHeadStore'
import { MusicMenu, MusicSheetLinks } from './MusicMenu'
import NotificationBell, { CountBadge } from './NotificationBell'
import QuickReviewButton from './QuickReviewButton'
import { OPEN_QUICK_REVIEW_EVENT, loadQuickReviewDialog } from '../../utils/quickReview'
import { isAuthPath } from '../../utils/authRedirect'
import { isMac } from '../../utils/platform'
import { OPEN_SEARCH_EVENT } from '../../utils/searchPalette'
import { showsBrandLanding } from '../../utils/brandLanding'
import { isSessionUnsettled } from '../../utils/unsettledSession'
import LazyCommandPalette from '../search/LazyCommandPalette'
import { preloadCommandPalette } from '../search/paletteLoader'

// 음악은 순위 바로가기 메뉴가 붙어 MusicMenu가 따로 그림.
// also는 주소가 달라도 같은 메뉴로 볼 하위 경로(커뮤니티 글 상세·글쓰기는 /board, 공연의 세트리스트는 /setlists 아래)
const NAV_LINKS = [
    { name: '리뷰', path: '/reviews' },
    { name: '리스트', path: '/lists' },
    { name: '커뮤니티', path: '/community', also: '/board/' },
    { name: '공연', path: '/concerts', also: '/setlists/' },
]
// 회원 목록과 관리 화면은 상단 메뉴 줄 대신 프로필 메뉴(데스크톱)와 메뉴 시트(모바일)
const MEMBERS_LINK = { name: '회원', path: '/members' }
// 모바일 햄버거 메뉴는 하단 탭바(홈·음악·평가·디깅·나)와 겹치지 않는 탐색 항목을 통일된 아이콘으로 배치
const MOBILE_EXTRA_LINKS = [
    { name: '리뷰', path: '/reviews', icon: MessageSquareText },
    { name: '리스트', path: '/lists', icon: ListMusic },
    { name: '커뮤니티', path: '/community', also: '/board/', icon: MessageCircle },
    { name: '공연', path: '/concerts', icon: Ticket },
    { name: '회원', path: '/members', icon: Users },
]

// 콘솔 어느 화면에서나 활성(NavLink 기본 하위 경로 일치). 배지는 신고 대기 수
const ADMIN_LINK = { name: '관리', path: '/admin' }

// 바탕 상자 없이 글자색만으로 현재 메뉴 표시
const desktopNavLinkClass = (active) =>
    `mb-tap inline-flex h-11 items-center rounded-lg px-2 text-title font-semibold transition-colors focus-visible:outline-offset-[-2px] ${active ? 'text-mb-text' : 'text-mb-text-2 hover:text-mb-text'}`
const mobileSheetLinkClass = ({ isActive }) =>
    `group flex h-11 items-center gap-3 rounded-md px-3 text-body transition-colors hover:bg-mb-surface-2 focus-visible:outline-offset-[-2px] ${isActive ? 'font-semibold text-mb-accent-text' : 'font-medium text-mb-text'}`

const CHECKING_LABEL = '연결 확인 중'

const DRAWER_EXIT_FALLBACK = 180
const MENU_EXIT_FALLBACK = 140

const QuickReviewDialog = lazy(loadQuickReviewDialog)

// 1024px 미만에서는 검색칸이 메뉴와 로그인 단추를 밀어내므로 모바일처럼 아이콘 단추
function SearchIconButton({ onOpen, className = '' }) {
    return (
        <button
            type="button"
            onClick={onOpen}
            onPointerEnter={preloadCommandPalette}
            onFocus={preloadCommandPalette}
            aria-label="검색"
            aria-haspopup="dialog"
            aria-keyshortcuts="Control+K Meta+K"
            className={`h-11 w-11 items-center justify-center rounded-lg text-mb-text hover:bg-mb-surface-2 focus-visible:outline-offset-[-2px] ${className}`}
        >
            <Search className="h-5 w-5" aria-hidden="true" />
        </button>
    )
}

function SearchTrigger({ onOpen }) {
    return (
        <button
            type="button"
            onClick={onOpen}
            onPointerEnter={preloadCommandPalette}
            onFocus={preloadCommandPalette}
            aria-haspopup="dialog"
            aria-keyshortcuts="Control+K Meta+K"
            className="hidden h-11 w-[196px] items-center gap-2 rounded-xl bg-mb-surface-2 px-3.5 text-left text-body text-mb-text-2 transition-colors hover:bg-mb-surface-3 hover:text-mb-text lg:flex xl:w-[248px]"
        >
            <Search className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span className="flex-1 truncate">음악, 회원, 리스트 검색</span>
            <kbd className="mb-kbd mb-kbd-plain" aria-hidden="true">{isMac ? '⌘K' : 'Ctrl K'}</kbd>
        </button>
    )
}

// 서버에 닿지 못해 로그인 여부를 모르는 동안의 회원 자리. 로그인 단추나 이름·아바타 없이 상태만
function SessionChecking({ className = 'gap-2' }) {
    return (
        <span className={`inline-flex items-center whitespace-nowrap text-body text-mb-text-2 ${className}`}>
            <CloudOff className="h-[18px] w-[18px] shrink-0" aria-hidden="true" />
            {CHECKING_LABEL}
        </span>
    )
}

export default function Navbar() {
    const { user, logoutToHome, loading, status } = useAuth()
    const unreadCount = useUnreadCount()
    const pendingReports = useAdminPendingCount()
    const pageBusy = usePageBusy()
    const coverHead = useCoverHeadState()
    // 색 머리가 막대 아래에 있는 동안만 막대도 머리 색, 지나면 흐림 막대
    const onCover = Boolean(coverHead.tone && coverHead.overHead)
    const isAdmin = user?.role === 'ADMIN'
    const adminLabel = pendingReports > 0 ? `${ADMIN_LINK.name}, 처리 대기 ${pendingReports}건` : ADMIN_LINK.name
    const location = useLocation()
    // 로그인 단서가 없는 기기는 첫 화면처럼 비로그인으로 보고 그림. 단서가 있을 때만 세션이 확인될 때까지 회원 자리 유지
    const authPending = isSessionUnsettled({ loading, status })
    const authOffline = authPending && !loading
    const onLanding = !user && !authPending && location.pathname === '/'
    // 경로·쿼리가 바뀌면 열린 메뉴를 즉시 false로 초기화해 원래 경로로 돌아와도 다시 열리지 않게 함
    const navKey = `${location.pathname}${location.search}`
    const [prevNavKey, setPrevNavKey] = useState(navKey)
    const [sheetOpen, setSheetOpen] = useState(false)
    const [sheetClosing, setSheetClosing] = useState(false)
    const [bellCloseSignal, setBellCloseSignal] = useState(0)
    const [paletteOpen, setPaletteOpen] = useState(false)
    const [reviewOpen, setReviewOpen] = useState(false)
    const [userMenuOpen, setUserMenuOpen] = useState(false)
    const [userMenuClosing, setUserMenuClosing] = useState(false)
    if (navKey !== prevNavKey) {
        setPrevNavKey(navKey)
        if (sheetOpen) setSheetOpen(false)
        if (sheetClosing) setSheetClosing(false)
        if (userMenuOpen) setUserMenuOpen(false)
        if (userMenuClosing) setUserMenuClosing(false)
        if (reviewOpen) setReviewOpen(false)
        if (paletteOpen) setPaletteOpen(false)
    }
    const userMenuRef = useRef(null)
    const userMenuButtonRef = useRef(null)
    const sheetButtonRef = useRef(null)
    const [sheetNode, setSheetNode] = useState(null)

    const closeSheet = () => {
        if (!sheetOpen) return
        setSheetOpen(false)
        setSheetClosing(true)
    }
    const closeSheetImmediate = () => {
        setSheetOpen(false)
        setSheetClosing(false)
    }
    const closeUserMenu = () => {
        if (!userMenuOpen) return
        setUserMenuOpen(false)
        setUserMenuClosing(true)
    }

    useEffect(() => {
        if (!sheetClosing) return undefined
        const timer = window.setTimeout(() => setSheetClosing(false), DRAWER_EXIT_FALLBACK)
        return () => window.clearTimeout(timer)
    }, [sheetClosing])

    useEffect(() => {
        if (!userMenuClosing) return undefined
        const timer = window.setTimeout(() => setUserMenuClosing(false), MENU_EXIT_FALLBACK)
        return () => window.clearTimeout(timer)
    }, [userMenuClosing])

    useModalLayer({ active: sheetOpen, layer: sheetNode, triggerRef: sheetButtonRef, onEscape: closeSheet })

    useEffect(() => {
        if (!userMenuOpen) return undefined
        const close = (event) => {
            if (event.type === 'keydown' && event.key !== 'Escape') return
            if (event.type === 'keydown') userMenuButtonRef.current?.focus()
            if (event.type === 'mousedown' && userMenuRef.current?.contains(event.target)) return
            setUserMenuOpen(false)
            setUserMenuClosing(true)
        }
        document.addEventListener('mousedown', close)
        document.addEventListener('keydown', close)
        return () => {
            document.removeEventListener('mousedown', close)
            document.removeEventListener('keydown', close)
        }
    }, [userMenuOpen])

    useEffect(() => {
        const onKeyDown = (event) => {
            // 단축키의 Ctrl·⌘를 누르는 순간 팔레트 청크를 미리 받음. 그래도 받는 중이면 대체 입력칸이 글자를 받아 둠
            if (event.key === 'Control' || event.key === 'Meta') {
                preloadCommandPalette()
                return
            }
            if (event.key.toLowerCase() !== 'k' || !(event.ctrlKey || event.metaKey) || event.altKey || event.shiftKey) return
            event.preventDefault()
            setPaletteOpen(true)
        }
        const onOpenRequest = () => setPaletteOpen(true)
        const onQuickReviewRequest = () => { if (user) setReviewOpen(true) }
        document.addEventListener('keydown', onKeyDown)
        window.addEventListener(OPEN_SEARCH_EVENT, onOpenRequest)
        window.addEventListener(OPEN_QUICK_REVIEW_EVENT, onQuickReviewRequest)
        return () => {
            document.removeEventListener('keydown', onKeyDown)
            window.removeEventListener(OPEN_SEARCH_EVENT, onOpenRequest)
            window.removeEventListener(OPEN_QUICK_REVIEW_EVENT, onQuickReviewRequest)
        }
    }, [user])

    const handleLogout = () => {
        setUserMenuOpen(false)
        setUserMenuClosing(false)
        closeSheetImmediate()
        logoutToHome()
    }

    // 온보딩은 자기 머리(로고 · 나중에 하기)를 씀. 검색·메뉴로 흐름을 벗어나지 않도록 전역 머리 숨김
    if (location.pathname.startsWith('/welcome')) return null
    const palette = paletteOpen && <LazyCommandPalette onClose={() => setPaletteOpen(false)} />
    // 비로그인 첫 화면(브랜드 랜딩)은 앵커 링크와 가입 단추만 있는 자기 머리를 씀. 검색칸·검색 단추 없이 단축키로만 검색 창을 엶
    if (showsBrandLanding(location.pathname, { user, loading, status })) return palette

    // 이메일 인증 전에는 대기 화면 밖으로 이어지는 메뉴를 감추고 로고와 로그아웃만 남김.
    // 로그인·가입 흐름도 같은 머리에 로고만(검색·메뉴·중복 로그인 단추 없음)
    const pending = Boolean(user?.emailVerificationPending)
    if (pending || isAuthPath(location.pathname)) {
        return (
            <header className="mb-glass sticky top-0 z-50 border-b border-mb-border [@media(max-height:500px)]:relative">
                <div className="mx-auto flex h-16 max-w-[1200px] items-center justify-between gap-4 px-5 md:px-10">
                    <Link to="/" className="inline-flex h-11 shrink-0 items-center rounded" aria-label={`${SITE_NAME} 홈`}>
                        <BrandLogo height={28} alt="" busy={pageBusy} />
                    </Link>
                    {pending && (
                        <Button variant="ghost" size="sm" onClick={handleLogout}>
                            <LogOut className="h-4 w-4" aria-hidden="true" />
                            로그아웃
                        </Button>
                    )}
                </div>
            </header>
        )
    }

    return (
        <header
            className={`mb-topbar sticky top-0 z-50 border-b ${onCover ? `border-transparent text-mb-on-cover ${coverHead.clearBar ? 'bg-transparent' : 'bg-mb-cover'}` : 'mb-glass border-mb-border'}`}
            style={onCover ? coverBarStyle(coverHead.tone) : undefined}
            data-slow={coverHead.slow || undefined}
        >
            <div className="mb-topbar-row mx-auto flex h-16 max-w-[1200px] items-center gap-4 px-5 max-[359px]:gap-2 md:px-10">
                <Link to="/" onClick={closeSheetImmediate} className="inline-flex h-11 shrink-0 items-center rounded lg:mr-2" aria-label={`${SITE_NAME} 홈`}>
                    <BrandLogo height={24} alt="" busy={pageBusy} className="sm:hidden" />
                    <BrandLogo height={28} alt="" busy={pageBusy} className="hidden sm:flex" />
                </Link>

                {!onLanding && <SearchTrigger onOpen={() => setPaletteOpen(true)} />}

                {/* 데스크톱 메뉴는 1024px부터. 그 아래는 메뉴 6개와 로그인 단추가 한 줄에 들어가지 않아 모바일 헤더·하단 탭 유지 */}
                <nav aria-label="주요 메뉴" className="hidden items-center gap-3 lg:flex xl:gap-5">
                    <MusicMenu linkClassName={desktopNavLinkClass} />
                    {NAV_LINKS.map((link) => (
                        <NavLink
                            key={link.path}
                            to={link.path}
                            className={({ isActive }) => desktopNavLinkClass(isActive || Boolean(link.also && location.pathname.startsWith(link.also)))}
                        >
                            {link.name}
                        </NavLink>
                    ))}
                </nav>

                <div className="ml-auto hidden items-center gap-2 lg:flex">
                    {authPending ? (
                        // 세션 복구 중에는 로그인·가입 단추가 번쩍이지 않도록 같은 크기의 빈 자리 유지. 서버에 닿지 못하면 그 자리에 상태만
                        <div className="flex h-11 w-[164px] items-center justify-end">
                            {authOffline && <SessionChecking />}
                        </div>
                    ) : user ? (
                        <>
                        <QuickReviewButton open={reviewOpen} onOpen={() => setReviewOpen(true)} className="flex" />
                        <NotificationBell count={unreadCount} />
                        <div
                            ref={userMenuRef}
                            className="relative"
                            onBlur={(event) => { if (!event.currentTarget.contains(event.relatedTarget)) closeUserMenu() }}
                        >
                            <button
                                ref={userMenuButtonRef}
                                type="button"
                                onClick={() => {
                                    if (userMenuOpen) closeUserMenu()
                                    else {
                                        setUserMenuClosing(false)
                                        setUserMenuOpen(true)
                                    }
                                }}
                                aria-expanded={userMenuOpen}
                                aria-controls={userMenuOpen ? 'user-menu' : undefined}
                                aria-label={isAdmin && pendingReports > 0 ? `${user.username}, 관리 처리 대기 ${pendingReports}건` : user.username}
                                className="mb-tap relative flex items-center gap-2 rounded-full p-1.5 hover:bg-mb-surface-2 focus-visible:outline-offset-[-2px] xl:pr-3"
                            >
                                <Avatar name={user.username} path={user.avatarPath} operator={isAdmin} size={32} />
                                {/* 관리 링크가 메뉴 안으로 들어가 처리 대기 수는 아바타 옆 배지로 */}
                                {isAdmin && <CountBadge count={pendingReports} className="absolute left-7 top-0.5" />}
                                {/* 1280px 미만은 검색칸·메뉴 링크·평가·알림 단추로 자리가 차 아바타만. 그 이상도 긴 이름이 머리를 넘기지 않게 말줄임 */}
                                <span className="hidden max-w-[104px] truncate text-title font-semibold text-mb-text xl:block">{user.username}</span>
                            </button>
                            {(userMenuOpen || userMenuClosing) && (
                                <div
                                    id="user-menu"
                                    data-state={userMenuOpen ? 'open' : 'closed'}
                                    onAnimationEnd={(event) => { if (!userMenuOpen && event.target === event.currentTarget) setUserMenuClosing(false) }}
                                    className="mb-menu-pop mb-menu-pop-right absolute right-0 top-full mt-2 w-52 overflow-hidden mb-float py-1.5 data-[state=closed]:pointer-events-none"
                                >
                                    <Link to="/profile" className="flex h-11 items-center gap-2 px-4 text-body text-mb-text hover:bg-mb-surface-2 focus-visible:outline-offset-[-2px]">
                                        <User className="h-4 w-4" aria-hidden="true" /> 내 프로필
                                    </Link>
                                    <Link to="/profile/edit" className="flex h-11 items-center gap-2 px-4 text-body text-mb-text hover:bg-mb-surface-2 focus-visible:outline-offset-[-2px]">
                                        <Settings className="h-4 w-4" aria-hidden="true" /> 계정 설정
                                    </Link>
                                    <div className="my-1.5 border-t border-mb-border" />
                                    <Link to={MEMBERS_LINK.path} className="flex h-11 items-center gap-2 px-4 text-body text-mb-text hover:bg-mb-surface-2 focus-visible:outline-offset-[-2px]">
                                        <Users className="h-4 w-4" aria-hidden="true" /> {MEMBERS_LINK.name}
                                    </Link>
                                    {isAdmin && (
                                        <Link to={ADMIN_LINK.path} aria-label={adminLabel} className="flex h-11 items-center gap-2 px-4 text-body text-mb-text hover:bg-mb-surface-2 focus-visible:outline-offset-[-2px]">
                                            <ShieldCheck className="h-4 w-4" aria-hidden="true" /> {ADMIN_LINK.name}
                                            <CountBadge count={pendingReports} />
                                        </Link>
                                    )}
                                    <div className="my-1.5 border-t border-mb-border" />
                                    <button type="button" onClick={handleLogout} className="flex h-11 w-full items-center gap-2 px-4 text-body text-mb-text hover:bg-mb-surface-2 focus-visible:outline-offset-[-2px]">
                                        <LogOut className="h-4 w-4" aria-hidden="true" /> 로그아웃
                                    </button>
                                </div>
                            )}
                        </div>
                        </>
                    ) : (
                        <>
                            <Button variant="secondary" to="/login">로그인</Button>
                            <Button to="/signup">회원가입</Button>
                        </>
                    )}
                </div>

                {/* 모바일 상단 우측: 통합 검색(음악·회원·리스트), 알림, 메뉴 */}
                <div className="ml-auto flex items-center gap-0.5 sm:gap-1 lg:hidden">
                    {!onLanding && (
                        <SearchIconButton
                            onOpen={() => {
                                closeSheetImmediate()
                                setPaletteOpen(true)
                            }}
                            className="flex"
                        />
                    )}
                    {user && <NotificationBell count={unreadCount} closeSignal={bellCloseSignal} onBeforeOpen={closeSheetImmediate} />}
                    {/* 다시 연결되면 들어올 알림 단추의 자리. 검색 단추가 옆으로 밀리지 않게 미리 확보 */}
                    {authPending && (
                        <span className="flex h-11 w-11 items-center justify-center text-mb-text-2">
                            {authOffline && <CloudOff role="img" aria-label={CHECKING_LABEL} className="h-5 w-5" />}
                        </span>
                    )}
                    <button
                        ref={sheetButtonRef}
                        type="button"
                        onClick={(event) => {
                            // 터치·포인터 클릭 시 닫기 버튼에 기본 포커스 링이 남지 않도록 해제
                            if (event.detail > 0) event.currentTarget.blur()
                            if (sheetOpen) {
                                closeSheet()
                            } else {
                                setBellCloseSignal((n) => n + 1)
                                setSheetClosing(false)
                                setSheetOpen(true)
                            }
                        }}
                        aria-label={`${sheetOpen ? '메뉴 닫기' : '메뉴 열기'}${isAdmin && pendingReports > 0 ? `, 신고 처리 대기 ${pendingReports}건` : ''}`}
                        aria-expanded={sheetOpen}
                        aria-controls={sheetOpen ? 'mobile-menu' : undefined}
                        className="mb-tap relative flex h-11 w-11 items-center justify-center rounded-lg text-mb-text hover:bg-mb-surface-2 focus:outline-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-mb-accent"
                    >
                        <span key={sheetOpen ? 'close' : 'menu'} className="mb-play-swap flex items-center justify-center">
                            {sheetOpen ? <X className="h-5 w-5" aria-hidden="true" /> : <Menu className="h-5 w-5" aria-hidden="true" />}
                        </span>
                        {isAdmin && !sheetOpen && <CountBadge count={pendingReports} className="absolute right-0.5 top-0.5" />}
                    </button>
                </div>
            </div>

            {palette}
            {reviewOpen && (
                <Suspense fallback={null}>
                    <QuickReviewDialog onClose={() => setReviewOpen(false)} />
                </Suspense>
            )}

            {(sheetOpen || sheetClosing) && (
                <>
                    {/* 미리듣기 막대(z-45)·하단 탭까지 덮어 드로어가 열린 동안 아래 조작 차단 */}
                    <div
                        aria-hidden="true"
                        onClick={closeSheet}
                        className={`${sheetOpen ? 'mb-backdrop-in' : 'mb-backdrop-out pointer-events-none'} fixed inset-x-0 bottom-0 top-16 z-[46] bg-black/35 lg:hidden`}
                    />
                    <div
                        ref={setSheetNode}
                        id="mobile-menu"
                        role="dialog"
                        aria-modal="true"
                        aria-label="메뉴"
                        tabIndex={-1}
                        onClick={(event) => { if (event.target.closest('a')) closeSheetImmediate() }}
                        onAnimationEnd={(event) => { if (!sheetOpen && event.target === event.currentTarget) setSheetClosing(false) }}
                        className={`${sheetOpen ? 'mb-drawer-in' : 'mb-drawer-out pointer-events-none'} mb-paper fixed inset-x-0 top-16 z-50 max-h-[calc(100dvh-4rem)] overflow-y-auto border-b border-mb-border bg-mb-surface px-3 pb-4 pt-2 focus:outline-none lg:hidden`}
                    >
                        {/* 대화상자 밖 머리글의 닫기(X) 단추에 닿지 못하는 스크린리더용 닫기. Tab 순서에는 넣지 않음 */}
                        <button type="button" tabIndex={-1} onClick={closeSheet} className="sr-only">메뉴 닫기</button>
                        <nav aria-label="모바일 메뉴">
                            <MusicSheetLinks excludeTabs />
                            <div className="mt-1.5 border-t border-mb-border/80 pt-1.5">
                                {MOBILE_EXTRA_LINKS.map((link) => {
                                    const Icon = link.icon
                                    const isHere = (isActive) => isActive || Boolean(link.also && location.pathname.startsWith(link.also))
                                    return (
                                        <NavLink key={link.path} to={link.path} className={({ isActive }) => mobileSheetLinkClass({ isActive: isHere(isActive) })}>
                                            {({ isActive }) => (
                                                <>
                                                    <Icon
                                                        className={`h-[18px] w-[18px] shrink-0 ${isHere(isActive) ? 'text-mb-accent-text' : 'text-mb-text-2 group-hover:text-mb-text'}`}
                                                        strokeWidth={2}
                                                        aria-hidden="true"
                                                    />
                                                    {link.name}
                                                </>
                                            )}
                                        </NavLink>
                                    )
                                })}
                                {isAdmin && (
                                    <NavLink to={ADMIN_LINK.path} aria-label={adminLabel} className={mobileSheetLinkClass}>
                                        {({ isActive }) => (
                                            <>
                                                <ShieldCheck
                                                    className={`h-[18px] w-[18px] shrink-0 ${isActive ? 'text-mb-accent-text' : 'text-mb-text-2 group-hover:text-mb-text'}`}
                                                    strokeWidth={2}
                                                    aria-hidden="true"
                                                />
                                                <span className="flex items-center gap-1.5">
                                                    {ADMIN_LINK.name}
                                                    <CountBadge count={pendingReports} />
                                                </span>
                                            </>
                                        )}
                                    </NavLink>
                                )}
                            </div>
                            <div className="mt-2 border-t border-mb-border/80 pt-3">
                                {authPending ? (
                                    <div className="flex h-11 items-center px-3">
                                        {authOffline && <SessionChecking className="gap-3" />}
                                    </div>
                                ) : user ? (
                                    <>
                                        <Link to="/profile" className="flex items-center gap-3 rounded-2xl bg-mb-surface-2 p-3 transition-colors hover:bg-mb-surface-3 focus-visible:outline-offset-[-2px]">
                                            <Avatar name={user.username} path={user.avatarPath} operator={isAdmin} size={36} />
                                            <span className="min-w-0 truncate text-title font-semibold text-mb-text">{user.username}</span>
                                        </Link>
                                        <div className="mt-1.5 space-y-0.5">
                                            <Link to="/profile/edit" className="group flex h-11 items-center gap-3 rounded-md px-3 text-body font-medium text-mb-text transition-colors hover:bg-mb-surface-2 focus-visible:outline-offset-[-2px]">
                                                <Settings className="h-[18px] w-[18px] shrink-0 text-mb-text-2 group-hover:text-mb-text" strokeWidth={2} aria-hidden="true" />
                                                계정 설정
                                            </Link>
                                            <button type="button" onClick={handleLogout} className="group flex h-11 w-full items-center gap-3 rounded-md px-3 text-body font-medium text-mb-text transition-colors hover:bg-mb-surface-2 focus-visible:outline-offset-[-2px]">
                                                <LogOut className="h-[18px] w-[18px] shrink-0 text-mb-text-2 group-hover:text-mb-text" strokeWidth={2} aria-hidden="true" />
                                                로그아웃
                                            </button>
                                        </div>
                                    </>
                                ) : (
                                    <div className="flex gap-2 py-1">
                                        <Button variant="secondary" to="/login" className="flex-1">로그인</Button>
                                        <Button to="/signup" className="flex-1">회원가입</Button>
                                    </div>
                                )}
                            </div>
                        </nav>
                    </div>
                </>
            )}
        </header>
    )
}
