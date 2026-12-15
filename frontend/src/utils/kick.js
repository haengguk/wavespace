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

const SHAKE_PX = [0, -7, 6, -5, 4, -2, 0]

// 꼭 채워야 할 칸이 빈 채로 보내려 할 때 좌우로 몇 번 흔듦. 움직임 줄이기 설정이면 생략
export function shake(element) {
    if (!element || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return
    running.get(element)?.cancel()
    const animation = element.animate(SHAKE_PX.map((x) => ({ transform: `translateX(${x}px)` })), { duration: 440, easing: 'ease-out' })
    running.set(element, animation)
}
