import { lazy, Suspense, useEffect, useId, useRef, useState } from 'react'
import { useLocation } from 'react-router-dom'
import { Bell } from 'lucide-react'
import useMediaQuery from '../../hooks/useMediaQuery'
import useModalLayer from '../../hooks/useModalLayer'
import { RollingNumber } from '../ui'

const loadNotificationPanel = () => import('../notifications/NotificationPanel')
const NotificationPanel = lazy(loadNotificationPanel)
const preloadPanel = () => { loadNotificationPanel() }

const MAX_SHOWN = 9
const EXIT_FALLBACK = 180
// 패널이 전체 폭 시트로 펼쳐지고 배경을 어둡히는 구간(lg 미만)과 같은 기준
const DESKTOP_QUERY = '(min-width: 1024px)'

// 알림 종과 관리 링크가 함께 쓰는 개수 배지. 0이면 그리지 않고, 읽는 문구는 감싼 링크의 aria-label이 맡음
export function CountBadge({ count, className = '' }) {
    if (count <= 0) return null
    return (
        <span
            aria-hidden="true"
            className={`flex h-[18px] min-w-[18px] items-center justify-center rounded-full bg-mb-accent px-1 text-xs font-semibold leading-none text-mb-accent-ink ${className}`}
        >
            {count > MAX_SHOWN ? `${MAX_SHOWN}+` : <RollingNumber value={count} />}
        </span>
    )
}

// 별도 화면으로 옮기지 않고 종 바로 아래에 목록을 펼침. 경로가 바뀌면 닫힘 상태를 유지해 돌아와도 다시 열리지 않음
export default function NotificationBell({ count, onBeforeOpen, closeSignal = 0 }) {
    const { pathname, search } = useLocation()
    const navKey = `${pathname}${search}`
    const [prevNavKey, setPrevNavKey] = useState(navKey)
    const [open, setOpen] = useState(false)
    const [closing, setClosing] = useState(false)
    const [prevCount, setPrevCount] = useState(count)
    const [prevCloseSignal, setPrevCloseSignal] = useState(closeSignal)
    const [ringTick, setRingTick] = useState(0)
    if (navKey !== prevNavKey) {
        setPrevNavKey(navKey)
        if (open) setOpen(false)
        if (closing) setClosing(false)
    }
    if (count !== prevCount) {
        setPrevCount(count)
        if (count > prevCount) setRingTick((tick) => tick + 1)
    }
    if (closeSignal !== prevCloseSignal) {
        setPrevCloseSignal(closeSignal)
        if (open) setOpen(false)
        if (closing) setClosing(false)
    }
    const wrapperRef = useRef(null)
    const buttonRef = useRef(null)
    const [panelNode, setPanelNode] = useState(null)
    const panelId = `notifications-${useId().replace(/:/g, '')}`
    // 모바일은 화면을 덮는 시트라 모달로 묶고, 데스크톱은 종 아래 팝오버라 배경을 그대로 둠
    const modal = !useMediaQuery(DESKTOP_QUERY)

    const closePanel = () => {
        if (!open) return
        setOpen(false)
        setClosing(true)
    }
    const closeImmediate = () => {
        setOpen(false)
        setClosing(false)
    }

    useEffect(() => {
        if (!closing) return undefined
        const timer = window.setTimeout(() => setClosing(false), EXIT_FALLBACK)
        return () => window.clearTimeout(timer)
    }, [closing])

    useEffect(() => {
        if (!open) return undefined
        const close = (event) => {
            if (event.type === 'keydown') {
                if (event.key !== 'Escape') return
                buttonRef.current?.focus()
            } else if (wrapperRef.current?.contains(event.target)) {
                return
            }
            setOpen(false)
            setClosing(true)
        }
        document.addEventListener('mousedown', close)
        document.addEventListener('keydown', close)
        return () => {
            document.removeEventListener('mousedown', close)
            document.removeEventListener('keydown', close)
        }
    }, [open])

    // Esc·바깥 클릭은 위 효과가 맡아 시트에서는 배경 차단과 초점 가두기만 추가
    useModalLayer({ active: open && modal, layer: panelNode, triggerRef: buttonRef })

    // 같은 주소로 가는 알림(댓글 위치 이동 등)은 경로가 그대로라 눌렀을 때 직접 닫음
    const handleClick = (event) => {
        if (event.target.closest('a')) closeImmediate()
    }

    // 데스크톱 팝오버는 Tab으로 종·패널 밖 요소로 옮기면 닫음. 받는 요소가 없는 흐림(창 전환, 누른 단추가 사라짐)은 무시
    const handleBlur = (event) => {
        if (modal) return
        const next = event.relatedTarget
        if (next && !event.currentTarget.contains(next)) closePanel()
    }

    return (
        <div ref={wrapperRef} className="relative" onClick={handleClick} onBlur={handleBlur}>
            <button
                ref={buttonRef}
                type="button"
                onClick={() => {
                    if (open) {
                        closePanel()
                    } else {
                        onBeforeOpen?.()
                        setClosing(false)
                        setOpen(true)
                    }
                }}
                onPointerEnter={preloadPanel}
                onFocus={preloadPanel}
                aria-haspopup="dialog"
                aria-expanded={open}
                aria-controls={open ? panelId : undefined}
                aria-label={count > 0 ? `알림, 안 읽음 ${count}개` : '알림'}
                className={`mb-tap relative flex h-11 w-11 items-center justify-center rounded-lg hover:bg-mb-surface-2 focus-visible:outline-offset-[-2px] ${open ? 'bg-mb-surface-2 text-mb-accent-text' : 'text-mb-text'}`}
            >
                <Bell key={ringTick} className={`h-5 w-5 ${ringTick > 0 ? 'mb-bell-ring' : ''}`} aria-hidden="true" />
                <CountBadge count={count} className="absolute right-0.5 top-0.5" />
            </button>
            {/* 모바일은 화면 폭 전체로 펼쳐 아래 본문과 구분되도록 어둡힘 */}
            {(open || closing) && (
                <div
                    aria-hidden="true"
                    onClick={closePanel}
                    className={`${open ? 'mb-backdrop-in' : 'mb-backdrop-out pointer-events-none'} fixed inset-x-0 bottom-0 top-16 bg-black/40 lg:hidden`}
                />
            )}
            {(open || closing) && (
                <Suspense fallback={null}>
                    <NotificationPanel
                        id={panelId}
                        panelRef={setPanelNode}
                        modal={modal}
                        state={open ? 'open' : 'closed'}
                        onClose={closePanel}
                        onExitEnd={() => setClosing(false)}
                    />
                </Suspense>
            )}
        </div>
    )
}
