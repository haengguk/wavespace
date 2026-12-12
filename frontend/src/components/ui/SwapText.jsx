import { useEffect, useLayoutEffect, useRef, useState } from 'react'

// 나가는 문구는 전환이 끝난 뒤 걷어 낸다
const OUT_MS = 600
// 진행 중인 교체가 거의 끝난 뒤에 다음 교체를 시작한다(도중에 끊으면 문구가 튄다)
const HOLD_MS = 280

// 문구가 바뀌면 이전 문구는 빠지고 새 문구가 들어오며, 폭은 새 문구에 맞게 스프링으로 따라간다.
// direction "up": 아래에서 올라옴, "down": 위에서 내려옴. 첫 렌더에는 움직이지 않는다.
export default function SwapText({ children, direction = 'up' }) {
    const text = String(children)
    const [state, setState] = useState({ shown: text, previous: null, tick: 0, at: 0 })
    const wrapRef = useRef(null)
    const innerRef = useRef(null)

    useEffect(() => {
        if (state.shown === text) return undefined
        const wait = Math.max(0, state.at + HOLD_MS - Date.now())
        const timer = setTimeout(() => {
            setState((prev) => ({ shown: text, previous: prev.shown, tick: prev.tick + 1, at: Date.now() }))
        }, wait)
        return () => clearTimeout(timer)
    }, [text, state.shown, state.at])

    useLayoutEffect(() => {
        const wrap = wrapRef.current
        const inner = innerRef.current
        if (!wrap || !inner) return undefined
        const fit = () => { wrap.style.width = `${inner.offsetWidth}px` }
        fit()
        const observer = new ResizeObserver(fit)
        observer.observe(inner)
        return () => observer.disconnect()
    }, [state.tick])

    useEffect(() => {
        if (state.tick === 0) return undefined
        const timer = setTimeout(() => setState((prev) => (prev.tick === state.tick ? { ...prev, previous: null } : prev)), OUT_MS)
        return () => clearTimeout(timer)
    }, [state.tick])

    const dir = direction === 'down' ? -1 : 1
    const animating = state.tick > 0

    return (
        <span ref={wrapRef} className="mb-swap" data-anim={animating || undefined} style={{ '--dir': dir }}>
            {state.previous !== null && (
                <span key={`out-${state.tick}`} className="mb-swap-out" aria-hidden="true">{state.previous}</span>
            )}
            {/* 인라인 요소는 ResizeObserver가 크기를 알리지 않아, 숨은 채 처음 그려진 뒤 보일 때 폭을 다시 재도록 인라인 블록 */}
            <span key={`in-${state.tick}`} ref={innerRef} className={`inline-block ${animating ? 'mb-swap-in' : ''}`}>{state.shown}</span>
        </span>
    )
}
