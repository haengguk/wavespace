import { useCallback, useSyncExternalStore } from 'react'

const hasMatchMedia = () => typeof window !== 'undefined' && typeof window.matchMedia === 'function'

// 미디어 쿼리 일치 여부 구독. matchMedia가 없는 환경은 fallback
export default function useMediaQuery(query, fallback = false) {
    const subscribe = useCallback((onChange) => {
        if (!hasMatchMedia()) return () => {}
        const list = window.matchMedia(query)
        list.addEventListener('change', onChange)
        return () => list.removeEventListener('change', onChange)
    }, [query])
    const getSnapshot = () => (hasMatchMedia() ? window.matchMedia(query).matches : fallback)
    return useSyncExternalStore(subscribe, getSnapshot, () => fallback)
}
