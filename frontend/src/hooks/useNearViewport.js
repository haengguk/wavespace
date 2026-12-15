import { useEffect, useRef, useState, useSyncExternalStore } from 'react'
import { isPageBusy, subscribeActivity } from '../utils/pageActivity'

const hasObserver = () => typeof window !== 'undefined' && typeof window.IntersectionObserver === 'function'

// 접힌 아래 영역을 화면에 가까워질 때 그리기 위한 [ref, near]. 한 번 true가 되면 유지.
// lazy가 false이거나 IntersectionObserver가 없는 환경은 처음부터 true.
// 위쪽 내용(피드 등)을 받는 중에는 아래 영역이 아직 화면 가까이 몰려 있어 관찰 보류
export default function useNearViewport({ lazy = true, rootMargin = '600px 0px' } = {}) {
    const ref = useRef(null)
    const immediate = !lazy || !hasObserver()
    const [near, setNear] = useState(immediate)
    const pageBusy = useSyncExternalStore(subscribeActivity, isPageBusy, () => false)
    // 화면이 넓어져 지연이 풀리면 관찰을 기다리지 않고 바로 표시
    if (immediate && !near) setNear(true)

    useEffect(() => {
        const node = ref.current
        if (near || pageBusy || !node) return undefined
        const observer = new IntersectionObserver((entries) => {
            if (entries.some((entry) => entry.isIntersecting)) setNear(true)
        }, { rootMargin })
        observer.observe(node)
        return () => observer.disconnect()
    }, [near, pageBusy, rootMargin])

    return [ref, near]
}
