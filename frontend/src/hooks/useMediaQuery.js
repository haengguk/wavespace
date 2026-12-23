import { useCallback, useSyncExternalStore } from 'react'

// Tailwind sm·md·lg·xl 바로 아래까지. min-width로 물으면 matchMedia 목업의 기본값(false)이 좁은 화면이 되므로 max-width로 물음
export const BELOW_SM = '(max-width: 639.98px)'
export const BELOW_MD = '(max-width: 767.98px)'
export const BELOW_LG = '(max-width: 1023.98px)'
export const BELOW_XL = '(max-width: 1279.98px)'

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
