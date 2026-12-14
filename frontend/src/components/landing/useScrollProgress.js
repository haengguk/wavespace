import { useEffect } from 'react'

const prefersReduced = () => typeof window !== 'undefined' && Boolean(window.matchMedia?.('(prefers-reduced-motion: reduce)').matches)

// 요소 윗변이 화면 높이의 start 지점에서 span만큼 올라오는 동안 0 → 1(기본: 아래 95% → 위 20%)
const progressOf = (element, start, span) => {
    const height = window.innerHeight || 1
    const top = element.getBoundingClientRect().top
    return Math.min(1, Math.max(0, (height * start - top) / (height * span)))
}

// 스크롤 진행도를 요소의 --p에 씀(리렌더 없음). 휠 한 칸의 계단을 rAF로 부드럽게 따라가고, 목표에 닿으면 반복을 멈춰 가만히 있을 때는 정지.
// 움직임 줄이기면 처음부터 완성 상태(1)
export default function useScrollProgress(ref, { start = 0.95, span = 0.75 } = {}) {
    useEffect(() => {
        const element = ref.current
        if (!element) return undefined
        if (prefersReduced()) {
            element.style.setProperty('--p', '1')
            return undefined
        }
        let current = progressOf(element, start, span)
        let target = current
        let frame = 0
        element.style.setProperty('--p', current.toFixed(4))

        const step = () => {
            const gap = target - current
            current = Math.abs(gap) < 0.0015 ? target : current + gap * 0.18
            element.style.setProperty('--p', current.toFixed(4))
            frame = current === target ? 0 : window.requestAnimationFrame(step)
        }
        const onScroll = () => {
            target = progressOf(element, start, span)
            if (!frame && target !== current) frame = window.requestAnimationFrame(step)
        }

        window.addEventListener('scroll', onScroll, { passive: true })
        window.addEventListener('resize', onScroll)
        return () => {
            window.cancelAnimationFrame(frame)
            window.removeEventListener('scroll', onScroll)
            window.removeEventListener('resize', onScroll)
        }
    }, [ref, start, span])
}
