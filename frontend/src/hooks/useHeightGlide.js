import { useCallback, useLayoutEffect, useRef } from 'react'

const EXPAND = ['var(--mb-spring-settle)', 'var(--mb-spring-settle-time)']
// 접을 때는 넘침 없는 곡선. 마지막 줄이 잘렸다 돌아오는 흔들림 방지
const COLLAPSE = ['var(--mb-ease-standard)', 'var(--mb-dur-5)']

// ref 요소의 높이를 from → to로 전환. 끝나면 인라인 높이를 비워 원래 레이아웃 규칙으로 복귀
// stop: 진행 중인 전환을 즉시 마무리. 다시 누를 때 현재 높이에서 이어 가도록 측정 뒤 호출
export default function useHeightGlide(ref) {
    const cleanupRef = useRef(null)

    useLayoutEffect(() => () => cleanupRef.current?.(), [])

    const stop = useCallback(() => cleanupRef.current?.(), [])

    const glide = useCallback((from, to, { onDone, collapse = false } = {}) => {
        const node = ref.current
        if (!node) return
        const [easing, duration] = collapse ? COLLAPSE : EXPAND
        node.style.transition = 'none'
        node.style.overflow = 'hidden'
        node.style.height = `${from}px`
        void node.offsetHeight
        node.style.transition = `height ${duration} ${easing}`
        node.style.height = `${to}px`
        const finish = () => {
            cleanupRef.current = null
            node.removeEventListener('transitionend', handleEnd)
            clearTimeout(timer)
            node.style.transition = ''
            node.style.overflow = ''
            node.style.height = ''
            onDone?.()
        }
        const handleEnd = (event) => {
            if (event.target === node && event.propertyName === 'height') finish()
        }
        node.addEventListener('transitionend', handleEnd)
        // transitionend가 오지 않는 경우(탭 전환·요소 숨김) 대비
        const timer = setTimeout(finish, 1200)
        cleanupRef.current = finish
    }, [ref])

    return { glide, stop }
}
