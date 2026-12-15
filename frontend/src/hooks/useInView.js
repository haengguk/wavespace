import { useEffect, useRef, useState } from 'react'

const hasObserver = () => typeof window !== 'undefined' && typeof window.IntersectionObserver === 'function'

// 한 번 화면에 들어오면 true 유지. 관찰기가 없는 환경(테스트 등)은 처음부터 true라 내용이 숨지 않음
export default function useInView({ threshold = 0.2, rootMargin = '0px 0px -8% 0px' } = {}) {
    const ref = useRef(null)
    const [seen, setSeen] = useState(() => !hasObserver())

    useEffect(() => {
        const node = ref.current
        if (seen || !node) return undefined
        const observer = new IntersectionObserver((entries) => {
            if (entries.some((entry) => entry.isIntersecting)) setSeen(true)
        }, { threshold, rootMargin })
        observer.observe(node)
        return () => observer.disconnect()
    }, [seen, threshold, rootMargin])

    return [ref, seen]
}
