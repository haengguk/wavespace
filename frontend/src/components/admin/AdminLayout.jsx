import { Fragment, Suspense, useEffect, useLayoutEffect, useRef, useState } from 'react'
import { NavLink, Outlet, matchPath, useLocation } from 'react-router-dom'
import useAdminPendingCount from '../../hooks/useAdminPendingCount'
import useNoIndex from '../../hooks/useNoIndex'
import { CountBadge } from '../layout/NotificationBell'
import { Skeleton } from '../ui'
import './admin.css'

// 대시보드 탭이 앞, 표·목록 탭이 뒤. 본문은 모든 탭이 탭 줄과 같은 1200px이라 탭을 오가도 오른쪽 끝이 흔들리지 않음
const LINKS = [
    { name: '개요', path: '/admin', end: true },
    { name: '디깅', path: '/admin/dig' },
    { name: '콘텐츠', path: '/admin/content' },
    { name: '카탈로그', path: '/admin/catalog' },
    { name: '신고', path: '/admin/reports', startsGroup: true },
    { name: '회원', path: '/admin/users' },
    { name: '아티스트', path: '/admin/artists' },
    { name: '작업', path: '/admin/jobs' },
    { name: '기록', path: '/admin/audit' },
]

const activeIndexOf = (pathname) => LINKS.findIndex((link) => matchPath({ path: link.path, end: link.end ?? false }, pathname))

// 탭 줄이 넘칠 때 지금 탭이 가려졌으면 가장 가까운 쪽 끝으로 넘김
function revealLink(list, link) {
    if (list.scrollWidth <= list.clientWidth) return
    const linkLeft = link.offsetLeft
    const linkRight = linkLeft + link.offsetWidth
    if (linkLeft < list.scrollLeft) list.scrollLeft = linkLeft
    else if (linkRight > list.scrollLeft + list.clientWidth) list.scrollLeft = linkRight - list.clientWidth
}

// 화면 이동이라 Tabs(role=tablist) 대신 링크 줄. 모양과 밑줄 스프링은 Tabs underline과 같게
export default function AdminLayout() {
    useNoIndex()
    const { pathname } = useLocation()
    const pending = useAdminPendingCount()
    const activeIndex = activeIndexOf(pathname)
    const listRef = useRef(null)
    const linkRefs = useRef([])
    const indicatorRef = useRef(null)
    const previousIndexRef = useRef(-1)
    const activeIndexRef = useRef(activeIndex)
    // 오른쪽에 가려진 탭이 남았는지(Tabs underline과 같은 끝 흐림 단서)
    const [fadeRight, setFadeRight] = useState(false)

    useLayoutEffect(() => {
        activeIndexRef.current = activeIndex
        const indicator = indicatorRef.current
        const list = listRef.current
        const link = linkRefs.current[activeIndex]
        if (!indicator || !list) return
        if (!link) {
            indicator.style.opacity = '0'
            previousIndexRef.current = -1
            return
        }
        const previous = previousIndexRef.current
        if (previous !== -1 && previous !== activeIndex) indicator.dataset.dir = activeIndex > previous ? 'next' : 'prev'
        else delete indicator.dataset.dir
        indicator.style.opacity = '1'
        indicator.style.left = `${link.offsetLeft}px`
        indicator.style.right = `${list.clientWidth - link.offsetLeft - link.offsetWidth}px`
        revealLink(list, link)
        previousIndexRef.current = activeIndex
    }, [activeIndex])

    // 글꼴 로딩·창 크기·배지 등장으로 칸 폭이 바뀌면 전환 없이 다시 맞춤. 밀려난 지금 탭도 다시 보이게 넘김
    useEffect(() => {
        const list = listRef.current
        if (!list) return undefined
        const updateFade = () => setFadeRight(list.scrollWidth - list.clientWidth - list.scrollLeft > 4)
        updateFade()
        const observer = new ResizeObserver(() => {
            updateFade()
            const indicator = indicatorRef.current
            const link = linkRefs.current[activeIndexRef.current]
            if (!indicator || !link) return
            delete indicator.dataset.dir
            indicator.style.left = `${link.offsetLeft}px`
            indicator.style.right = `${list.clientWidth - link.offsetLeft - link.offsetWidth}px`
            revealLink(list, link)
        })
        observer.observe(list)
        linkRefs.current.forEach((link) => link && observer.observe(link))
        list.addEventListener('scroll', updateFade, { passive: true })
        return () => {
            observer.disconnect()
            list.removeEventListener('scroll', updateFade)
        }
    }, [])

    return (
        // 내용이 짧은 탭도 푸터 위까지 바탕색이 이어지도록 본문(main)과 같은 최소 높이
        <div className="mb-admin-theme min-h-dvh bg-mb-bg">
            <nav aria-label="관리 메뉴" className="border-b border-mb-border bg-mb-surface pt-2 md:pt-3">
                <div className="mx-auto max-w-[1200px] px-5 md:px-10">
                    <ul
                        ref={listRef}
                        className={`mb-scrollbar-none relative flex overflow-x-auto ${fadeRight ? '[mask-image:linear-gradient(to_right,#000_calc(100%-24px),transparent)]' : ''}`}
                    >
                        {LINKS.map((link, index) => {
                            const reports = link.path === '/admin/reports'
                            const label = reports && pending > 0 ? `${link.name}, 처리 대기 ${pending}건` : undefined
                            return (
                                <Fragment key={link.path}>
                                    {/* 대시보드와 운영 탭 사이 구분선. 밑줄 위치를 링크의 offsetLeft로 재므로 li에 position을 주지 않고 칸 하나로 둠 */}
                                    {link.startsGroup && (
                                        <li aria-hidden="true" className="mx-1 flex flex-none items-center sm:mx-2">
                                            <span className="h-4 w-px bg-mb-border" />
                                        </li>
                                    )}
                                    <li className="flex flex-none">
                                        <NavLink
                                            ref={(node) => { linkRefs.current[index] = node }}
                                            to={link.path}
                                            end={link.end}
                                            aria-label={label}
                                            className={({ isActive }) => `flex min-h-11 items-center justify-center gap-1.5 whitespace-nowrap px-3 py-3 text-title font-semibold transition-colors focus-visible:outline-offset-[-2px] sm:px-4 ${isActive ? 'text-mb-accent-text' : 'text-mb-text-2 hover:text-mb-text'}`}
                                        >
                                            {link.name}
                                            {reports && <CountBadge count={pending} className="mb-admin-count" />}
                                        </NavLink>
                                    </li>
                                </Fragment>
                            )
                        })}
                        <span
                            ref={indicatorRef}
                            aria-hidden="true"
                            className="mb-tab-indicator pointer-events-none absolute bottom-0 h-[2px] bg-mb-accent opacity-0"
                        />
                    </ul>
                </div>
            </nav>
            <div className="mx-auto max-w-[1200px] px-5 pb-16 md:px-10">
                {/* 탭을 옮길 때 다음 화면 조각만 기다리고 탭 줄은 그대로 */}
                <Suspense fallback={<div className="pt-6" aria-busy="true"><Skeleton height={40} width={160} /><Skeleton height={200} borderRadius={8} className="mt-6" /></div>}>
                    <Outlet />
                </Suspense>
            </div>
        </div>
    )
}
