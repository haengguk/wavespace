import { useCallback, useEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { ToastContext } from './toastState'

const SHORT_MS = 4000
const LONG_MS = 6000
// 이 글자 수를 넘으면 읽을 시간을 더 준다
const LONG_TEXT = 20
const EXIT_MS = 150

const ACTION_CLASS = "relative inline-flex h-9 shrink-0 items-center rounded px-2 text-title font-semibold text-white hover:bg-white/10 focus-visible:outline-white before:absolute before:-inset-y-1 before:inset-x-0 before:content-['']"

// 알림마다 새로 마운트되므로 정지·남은 시간 상태가 알림 단위로 초기화된다.
function ToastItem({ item, onDone }) {
    const [closing, setClosing] = useState(false)
    const [hovered, setHovered] = useState(false)
    const [focused, setFocused] = useState(false)
    // 동작 버튼이 있으면 누를 시간도 더 줌
    const remainingRef = useRef(item.message.length > LONG_TEXT || item.action || item.secondaryAction ? LONG_MS : SHORT_MS)
    const paused = hovered || focused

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

    const { action, secondaryAction } = item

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
            data-closing={closing || undefined}
            onPointerEnter={(event) => { if (event.pointerType === 'mouse') setHovered(true) }}
            onPointerLeave={() => setHovered(false)}
            onFocus={() => setFocused(true)}
            onBlur={(event) => { if (!event.currentTarget.contains(event.relatedTarget)) setFocused(false) }}
            className="mb-toast pointer-events-auto flex min-h-11 w-fit max-w-[464px] flex-wrap items-center gap-x-3 gap-y-1 rounded-lg bg-mb-text px-4 py-2 text-body leading-snug text-white"
        >
            <span className="min-w-0 flex-1">{item.message}</span>
            {(secondaryAction || action) && (
                <div className="-mr-2 ml-auto flex shrink-0 items-center gap-2">
                    {secondaryAction && renderAction(secondaryAction)}
                    {action && renderAction(action)}
                </div>
            )}
        </div>
    )
}

// 성공 알림 전용. 한 번에 하나만 보이고 나머지는 큐에서 기다린다.
export function ToastProvider({ children }) {
    const [queue, setQueue] = useState([])
    const idRef = useRef(0)
    const current = queue[0]

    const toast = useCallback((message, options = {}) => {
        idRef.current += 1
        const item = {
            id: idRef.current,
            message,
            action: options.action || null,
            secondaryAction: options.secondaryAction || null,
        }
        setQueue((prev) => (prev.length > 0 && prev[prev.length - 1].message === message ? prev : [...prev, item]))
    }, [])

    const handleDone =useCallback(() => setQueue((prev) => prev.slice(1)), [])

    return (
        <ToastContext.Provider value={toast}>
            {children}
            <div role="status" aria-live="polite" className="pointer-events-none fixed inset-x-0 bottom-[calc(var(--mb-bottom-h)+16px)] z-[70] flex justify-center px-4">
                {current && <ToastItem key={current.id} item={current} onDone={handleDone} />}
            </div>
        </ToastContext.Provider>
    )
}
