import { useCallback, useEffect, useId, useRef, useState } from 'react'
import { Link, useLocation } from 'react-router-dom'
import { CalendarDays, ChartColumn, ChevronDown, Compass, Disc3, Flame, Star } from 'lucide-react'

// 대상(앨범·곡·아티스트)은 순위 화면 위 탭이 고르므로 메뉴는 정렬만 정하고 기본 대상인 앨범으로 엶
function rankingPath(sort) {
    return sort === 'rating' ? '/rankings' : `/rankings?sort=${sort}`
}

// 연도·장르·대상을 바꿔도 같은 정렬이면 같은 메뉴 항목으로 봄
const isRanking = (sort) => (location) => {
    if (location.pathname !== '/rankings') return false
    return (new URLSearchParams(location.search).get('sort') ?? 'rating') === sort
}

// '음악' 자체가 메뉴 단추라 음악 찾기·새로 나온 앨범도 메뉴 항목으로. 디깅은 모르는 곡을 듣는 기본 진입이라 맨 앞
const BROWSE_LINKS = [
    {
        key: 'dig',
        name: '디깅',
        icon: Disc3,
        to: '/dig',
        isCurrent: (location) => location.pathname === '/dig' || location.pathname.startsWith('/dig/'),
    },
    { key: 'browse', name: '음악 찾기', icon: Compass, to: '/songs', isCurrent: (location) => location.pathname === '/songs' },
    {
        key: 'new-releases',
        name: '새로 나온 앨범',
        icon: CalendarDays,
        to: '/new-releases',
        isCurrent: (location) => location.pathname === '/new-releases',
    },
]

const RANKING_LINKS = [
    { sort: 'week', name: '이번 주 인기', icon: Flame },
    { sort: 'rating', name: '평점 순위', icon: Star },
    { sort: 'popular', name: '많이 평가된', icon: ChartColumn },
].map(({ sort, name, icon }) => ({ key: `ranking-${sort}`, name, icon, to: rankingPath(sort), isCurrent: isRanking(sort) }))

const OPEN_DELAY = 120
// 단추에서 패널로 비스듬히 내려가는 동안 닫히지 않도록 여유
const CLOSE_DELAY = 200
// 닫힘 애니메이션이 끝나지 않는 환경 대비
const EXIT_FALLBACK = 250

const isMusicPath = (pathname) => ['/dig', '/songs', '/rankings', '/new-releases'].some((path) => pathname.startsWith(path))

function MenuLink({ link, location, linkClassName }) {
    const current = link.isCurrent(location)
    const Icon = link.icon
    return (
        <Link
            to={link.to}
            aria-current={current ? 'page' : undefined}
            className={`group flex h-11 items-center gap-3 rounded-md ${linkClassName} ${current ? 'font-semibold text-mb-accent-text' : 'font-medium text-mb-text'}`}
        >
            <Icon
                className={`h-[18px] w-[18px] shrink-0 ${current ? '' : 'text-mb-text-2 group-hover:text-mb-text'}`}
                strokeWidth={2}
                aria-hidden="true"
            />
            {link.name}
        </Link>
    )
}

// 모바일 시트는 정렬 3개 대신 단일 순위 링크로 축약해 메뉴 인지 부하 감소
const MOBILE_RANKING_LINK = {
    key: 'ranking',
    name: '순위',
    icon: Star,
    to: '/rankings',
    isCurrent: (location) => location.pathname === '/rankings',
}

// 모바일은 하단 탭에 이미 있는 항목을 시트에서 뺌
const BOTTOM_TAB_KEYS = ['dig', 'browse']

function MenuLinks({ location, linkClassName, dividerClassName = '', excludeTabs = false }) {
    const browseLinks = excludeTabs ? BROWSE_LINKS.filter((link) => !BOTTOM_TAB_KEYS.includes(link.key)) : BROWSE_LINKS
    const renderLink = (link) => (
        <li key={link.key}><MenuLink link={link} location={location} linkClassName={linkClassName} /></li>
    )
    if (excludeTabs) {
        return <ul>{[...browseLinks, MOBILE_RANKING_LINK].map(renderLink)}</ul>
    }
    return (
        <>
            <ul>{browseLinks.map(renderLink)}</ul>
            {/* 디깅·음악 찾기·새로 나온 앨범과 순위 바로가기의 경계 */}
            <ul aria-label="순위" className={`relative mt-1.5 pt-1.5 before:absolute before:inset-x-0 before:top-0 before:border-t before:border-mb-border before:content-[''] ${dividerClassName}`}>
                {RANKING_LINKS.map(renderLink)}
            </ul>
        </>
    )
}

// '음악' 단추가 음악 찾기·순위 바로가기 묶음을 여닫음(APG 내비게이션 공개 패턴, menu 역할 아님).
// 마우스는 올리고 잠시 머물면 열리고, 눌러 연 메뉴는 Esc·바깥 클릭·포커스 이탈·이동으로만 닫힘
export function MusicMenu({ linkClassName }) {
    const location = useLocation()
    const idBase = useId()
    const panelId = `${idBase}-panel`
    // 연 이동(location.key)과 여는 방식을 함께 저장해 다른 화면으로 옮기면 저절로 닫힌 상태
    const [menu, setMenu] = useState(null)
    const [closingKey, setClosingKey] = useState(null)
    const timerRef = useRef(null)
    const wrapperRef = useRef(null)
    const buttonRef = useRef(null)

    const open = menu?.key === location.key
    const closing = !open && closingKey === location.key

    const clearTimer = useCallback(() => clearTimeout(timerRef.current), [])

    const close = useCallback(() => {
        clearTimer()
        if (!open) return
        setMenu(null)
        setClosingKey(location.key)
    }, [clearTimer, open, location.key])

    const openVia = (via) => {
        clearTimer()
        setClosingKey(null)
        setMenu({ key: location.key, via })
    }

    useEffect(() => () => clearTimeout(timerRef.current), [])

    useEffect(() => {
        if (!closing) return undefined
        const timer = setTimeout(() => setClosingKey(null), EXIT_FALLBACK)
        return () => clearTimeout(timer)
    }, [closing])

    useEffect(() => {
        if (!open) return undefined
        const onKeyDown = (event) => {
            if (event.key !== 'Escape') return
            close()
            buttonRef.current?.focus()
        }
        const onPointerDown = (event) => {
            if (!wrapperRef.current?.contains(event.target)) close()
        }
        document.addEventListener('keydown', onKeyDown)
        document.addEventListener('pointerdown', onPointerDown)
        return () => {
            document.removeEventListener('keydown', onKeyDown)
            document.removeEventListener('pointerdown', onPointerDown)
        }
    }, [open, close])

    const handlePointerEnter = (event) => {
        if (event.pointerType !== 'mouse') return
        clearTimer()
        if (!open) timerRef.current = setTimeout(() => openVia('hover'), OPEN_DELAY)
    }

    const handlePointerLeave = (event) => {
        if (event.pointerType !== 'mouse') return
        clearTimer()
        if (open && menu.via === 'hover') timerRef.current = setTimeout(close, CLOSE_DELAY)
    }

    // 올려서 열린 뒤 누르면 닫지 않고 붙잡아 둠. 바로 닫히면 연 직후 누른 사람에게 메뉴가 사라져 보임
    const handleClick = () => {
        if (!open) openVia('click')
        else if (menu.via === 'hover') setMenu({ ...menu, via: 'click' })
        else close()
    }

    const handleButtonKeyDown = (event) => {
        if (event.key !== 'ArrowDown' || !open) return
        event.preventDefault()
        wrapperRef.current?.querySelector(`#${CSS.escape(panelId)} a`)?.focus()
    }

    return (
        <div
            ref={wrapperRef}
            className="relative flex items-center"
            onPointerEnter={handlePointerEnter}
            onPointerLeave={handlePointerLeave}
            onBlur={(event) => { if (!wrapperRef.current?.contains(event.relatedTarget)) close() }}
        >
            <button
                ref={buttonRef}
                type="button"
                aria-expanded={open}
                aria-controls={panelId}
                onClick={handleClick}
                onKeyDown={handleButtonKeyDown}
                className={`gap-1 ${linkClassName(open || isMusicPath(location.pathname))}`}
            >
                음악
                <ChevronDown className="mb-chevron-flip h-4 w-4" data-flipped={open ? '' : undefined} aria-hidden="true" />
            </button>

            {(open || closing) && (
                // 위쪽 8px 여백도 패널의 일부라 단추에서 내려가는 동안 마우스가 메뉴 밖으로 나가지 않음. 항목 아이콘이 '음악' 글자 왼쪽 끝에 맞도록 패널 안쪽 여백만큼 왼쪽으로
                <div className="absolute -left-[18px] top-full z-10 w-60 pt-2">
                    <div
                        id={panelId}
                        data-state={open ? 'open' : 'closed'}
                        onAnimationEnd={(event) => { if (!open && event.target === event.currentTarget) setClosingKey(null) }}
                        className="mb-menu-pop mb-float p-1.5 data-[state=closed]:pointer-events-none"
                    >
                        <MenuLinks
                            location={location}
                            linkClassName="px-3 text-body hover:bg-mb-surface-2 focus-visible:outline-offset-[-2px]"
                        />
                    </div>
                </div>
            )}
        </div>
    )
}

// 모바일 시트에서는 접지 않고 '음악' 카테고리 라벨 아래에 한 묶음으로 펼쳐 둠
export function MusicSheetLinks({ excludeTabs = false }) {
    const location = useLocation()
    const titleId = useId()
    return (
        <div>
            <p id={titleId} className="px-3 pb-1 pt-1.5 text-sm font-semibold text-mb-text-2">
                음악
            </p>
            <div role="group" aria-labelledby={titleId}>
                <MenuLinks
                    location={location}
                    linkClassName="px-3 text-body hover:bg-mb-surface-2 focus-visible:outline-offset-[-2px]"
                    excludeTabs={excludeTabs}
                />
            </div>
        </div>
    )
}
