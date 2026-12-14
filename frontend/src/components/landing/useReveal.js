import { useEffect, useRef, useState } from 'react'
import { afterBootSplash } from '../../utils/bootSplash'

const hasObserver = () => typeof window !== 'undefined' && typeof window.IntersectionObserver === 'function'
// 블록의 15%가 화면에 들어오면 등장. 화면보다 훨씬 큰 블록은 비율이 15%에 못 미칠 수 있어 화면 높이의 15%를 채워도 등장
const VISIBLE = 0.15

// 한 번 보이면 다시 숨기지 않음. immediate면 스크롤을 기다리지 않고 시작 화면이 걷히기 시작할 때 등장.
// 관찰기가 없는 환경(테스트 등)은 처음부터 보임
export default function useReveal({ immediate = false } = {}) {
    const ref = useRef(null)
    const [shown, setShown] = useState(() => !hasObserver())

    useEffect(() => {
        if (shown) return undefined
        if (immediate) {
            // 숨은 상태가 한 번 그려진 뒤 바꿔야 전환이 일어나므로 두 프레임 뒤
            let outer = 0
            let inner = 0
            const cancel = afterBootSplash(() => {
                outer = requestAnimationFrame(() => { inner = requestAnimationFrame(() => setShown(true)) })
            })
            return () => { cancel(); cancelAnimationFrame(outer); cancelAnimationFrame(inner) }
        }
        const node = ref.current
        if (!node) return undefined
        const observer = new IntersectionObserver((entries) => {
            const entry = entries[entries.length - 1]
            if (!entry?.isIntersecting) return
            const ratio = entry.intersectionRatio ?? 1
            const height = entry.intersectionRect?.height ?? 0
            if (ratio >= VISIBLE || height >= window.innerHeight * VISIBLE) setShown(true)
        }, { threshold: [0, 0.05, 0.1, VISIBLE] })
        observer.observe(node)
        return () => observer.disconnect()
    }, [shown, immediate])

    return [ref, shown]
}
