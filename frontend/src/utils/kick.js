const KICK_PX = 8
const running = new WeakMap()

// 한계를 넘었을 때 요소를 옆으로 한 번 튕긴다. 움직임을 줄이는 설정이면 아무것도 하지 않는다.
export function kick(element) {
    if (!element || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return
    const style = getComputedStyle(document.documentElement)
    const duration = parseFloat(style.getPropertyValue('--mb-spring-settle-time')) || 680
    const easing = style.getPropertyValue('--mb-spring-settle').trim() || 'ease-out'
    running.get(element)?.cancel()
    const animation = element.animate(
        [{ transform: `translateX(${KICK_PX}px)` }, { transform: 'none' }],
        { duration, easing },
    )
    running.set(element, animation)
}
