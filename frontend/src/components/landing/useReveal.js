import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { afterBootSplash } from '../../utils/bootSplash'

const hasObserver = () => typeof window !== 'undefined' && typeof window.IntersectionObserver === 'function'
const STACKED_QUERY = '(max-width: 1023px)'
// 블록의 15%가 화면에 들어오면 등장. 화면보다 훨씬 큰 블록은 비율이 15%에 못 미칠 수 있어 화면 높이의 15%를 채워도 등장
const VISIBLE = 0.15

const isSeen = ({ isIntersecting, intersectionRatio, intersectionRect }) => isIntersecting
    && ((intersectionRatio ?? 1) >= VISIBLE || (intersectionRect?.height ?? 0) >= window.innerHeight * VISIBLE)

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
            if (entry && isSeen(entry)) setShown(true)
        }, { threshold: [0, 0.05, 0.1, VISIBLE] })
        observer.observe(node)
        return () => observer.disconnect()
    }, [shown, immediate])

    return [ref, shown]
}

// 세로로 쌓이는 폭(lg 미만)에서는 묶음이 화면보다 길어, 한꺼번에 등장시키면 아래쪽 그림은 보이기 전에 전환이 끝남.
// 묶음이 보이는 순간 안의 요소를 다시 숨겨(data-wait) 두고 각자 화면에 들어올 때 등장. 함께 들어온 요소끼리는 순서 간격 유지(--from)
export function useStackedReveal(ref, shown, immediate) {
    useLayoutEffect(() => {
        const group = ref.current
        if (!shown || immediate || !group || !hasObserver() || !window.matchMedia(STACKED_QUERY).matches) return undefined
        const observer = new IntersectionObserver((entries) => {
            const seen = entries.filter(isSeen).map((entry) => entry.target)
            const order = (node) => Number(node.style.getPropertyValue('--i')) || 0
            const from = Math.min(...seen.map(order))
            seen.forEach((node) => {
                observer.unobserve(node)
                node.style.setProperty('--from', from)
                delete node.dataset.wait
            })
        }, { threshold: [0, 0.05, 0.1, VISIBLE] })
        group.querySelectorAll('.lv-st').forEach((node) => {
            node.dataset.wait = ''
            observer.observe(node)
        })
        return () => observer.disconnect()
    }, [ref, shown, immediate])
}
