import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { X } from 'lucide-react'
import { ToastContext } from './toastState'

const SHORT_MS = 4000
const LONG_MS = 6000
// 되돌리기 같은 동작은 키보드·화면 낭독 사용자도 제시간에 닿을 수 있게 더 길게(WCAG 2.2.1)
const ACTION_MS = 10000
// 이 글자 수를 넘으면 읽을 시간을 더 줌
const LONG_TEXT = 20
const EXIT_MS = 150
// 비켜 간 동작 줄과의 간격
const CLEAR_GAP = 8

const ACTION_CLASS = "relative inline-flex h-9 shrink-0 items-center rounded px-2 text-title font-semibold text-white hover:bg-white/10 focus-visible:outline-white before:absolute before:-inset-y-1 before:inset-x-0 before:content-['']"

// 알림마다 새로 마운트되므로 정지·남은 시간 상태가 알림 단위로 초기화. 터치 기기는 탭으로 일시정지, X 버튼으로 즉시 닫기 지원
function ToastItem({ item, onDone }) {
    const [closing, setClosing] = useState(false)
    const [hovered, setHovered] = useState(false)
    const [focused, setFocused] = useState(false)
    const [touchPaused, setTouchPaused] = useState(false)
    const remainingRef = useRef(item.action || item.secondaryAction ? ACTION_MS : item.message.length > LONG_TEXT ? LONG_MS : SHORT_MS)
    const paused = hovered || focused || touchPaused

    useEffect(() => {
        if (closing || paused) return undefined
        const startedAt = Date.now()
        const timer = setTimeout(() => setClosing(true), remainingRef.current)
        return () => {
            remainingRef.current -= Date.now() - startedAt
            clearTimeout(timer)
        }
    }, [closing, paused])

    useEffect(() => {
        if (!closing) return undefined
        const timer = setTimeout(onDone, EXIT_MS)
        return () => clearTimeout(timer)
    }, [closing, onDone])

    const { action, secondaryAction, tone } = item
    const isError = tone === 'error'

    const renderAction = (act) => (
        act.to ? (
            <Link to={act.to} state={act.state} onClick={() => setClosing(true)} className={ACTION_CLASS}>
                {act.label}
            </Link>
        ) : (
            <button type="button" onClick={() => { act.onClick?.(); setClosing(true) }} className={ACTION_CLASS}>
                {act.label}
            </button>
        )
    )

    return (
        <div
            role={isError ? 'alert' : undefined}
            data-closing={closing || undefined}
            onPointerEnter={(event) => { if (event.pointerType === 'mouse') setHovered(true) }}
            onPointerLeave={() => setHovered(false)}
            onPointerDown={(event) => {
                if (event.pointerType === 'touch' && !event.target.closest('button, a')) {
                    setTouchPaused((value) => !value)
                }
            }}
            onFocus={() => setFocused(true)}
            onBlur={(event) => { if (!event.currentTarget.contains(event.relatedTarget)) setFocused(false) }}
            className={`mb-toast pointer-events-auto flex min-h-11 w-fit max-w-[464px] flex-wrap items-center gap-x-2.5 gap-y-1 rounded-lg py-2 pl-4 pr-2 text-body leading-snug text-white ${isError ? 'bg-mb-danger' : 'bg-mb-text'}`}
        >
            <span className="min-w-0 flex-1">{item.message}</span>
            <div className="ml-auto flex shrink-0 items-center gap-1">
                {secondaryAction && renderAction(secondaryAction)}
                {action && renderAction(action)}
                <button
                    type="button"
                    onClick={() => setClosing(true)}
                    aria-label="알림 닫기"
                    className="relative inline-flex h-9 w-9 shrink-0 items-center justify-center rounded text-white/80 before:absolute before:-inset-1 before:content-[''] hover:bg-white/10 hover:text-white focus-visible:outline-white"
                >
                    <X className="h-4 w-4" aria-hidden="true" />
                </button>
            </div>
        </div>
    )
}

// 화면 아래쪽의 주요 동작 줄에 data-toast-above를 달면, 알림이 그 줄과 겹칠 때만 줄 위로 올림.
// 알림이 떠 있는 동안 스크롤·창 크기에 맞춰 다시 계산
function useClearOfActions(active) {
    const boxRef = useRef(null)
    const liftRef = useRef(0)

    useLayoutEffect(() => {
        const box = boxRef.current
        const place = () => {
            const row = document.querySelector('[data-toast-above]')?.getBoundingClientRect()
            const rect = box.getBoundingClientRect()
            const top = rect.top + liftRef.current
            const bottom = rect.bottom + liftRef.current
            const lift = row && row.top < bottom && row.bottom > top ? bottom - row.top + CLEAR_GAP : 0
            if (lift === liftRef.current) return
            liftRef.current = lift
            box.style.setProperty('--toast-lift', `${lift}px`)
        }
        if (!active) return undefined
        place()
        window.addEventListener('scroll', place, { passive: true })
        window.addEventListener('resize', place)
        return () => {
            window.removeEventListener('scroll', place)
            window.removeEventListener('resize', place)
        }
    }, [active])

    return boxRef
}

// 토스트 알림 큐. 한 번에 하나만 표시
export function ToastProvider({ children }) {
    const [queue, setQueue] = useState([])
    const idRef = useRef(0)
    const current = queue[0]
    const boxRef = useClearOfActions(current?.id)

    const toast = useCallback((message, options = {}) => {
        idRef.current += 1
        const item = {
            id: idRef.current,
            message,
            tone: options.tone || 'default',
            action: options.action || null,
            secondaryAction: options.secondaryAction || null,
        }
        setQueue((prev) => (prev.length > 0 && prev[prev.length - 1].message === message ? prev : [...prev, item]))
    }, [])

    const handleDone = useCallback(() => setQueue((prev) => prev.slice(1)), [])
    const currentIsError = current?.tone === 'error'

    // 일반 알림은 늘 붙어 있는 polite 영역에 넣어 낭독 누락 방지, 오류는 그 밖에서 자체 alert로. 라이브 영역 중첩 없음
    return (
        <ToastContext.Provider value={toast}>
            {children}
            <div ref={boxRef} className="pointer-events-none fixed inset-x-0 bottom-[calc(var(--mb-bottom-h)+16px+var(--toast-lift,0px))] z-[70] flex justify-center px-4">
                <div role="status" aria-live="polite" className="flex justify-center">
                    {current && !currentIsError && <ToastItem key={current.id} item={current} onDone={handleDone} />}
                </div>
                {currentIsError && <ToastItem key={current.id} item={current} onDone={handleDone} />}
            </div>
        </ToastContext.Provider>
    )
}
