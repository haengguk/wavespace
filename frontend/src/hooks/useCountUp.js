import { useEffect, useState } from 'react'

const reducedMotion = () => typeof window !== 'undefined'
    && typeof window.matchMedia === 'function'
    && window.matchMedia('(prefers-reduced-motion: reduce)').matches

// active가 되고 delay 뒤에 0에서 target까지 3차 감속으로 셈. 감싼 블록이 떠오르는 동안 다 올라 버리지 않도록 delay로 늦춤.
// 움직임 줄이기 설정이면 바로 끝값
export default function useCountUp(target, active, { duration = 1100, delay = 0 } = {}) {
    const [value, setValue] = useState(0)

    useEffect(() => {
        if (!active) return undefined
        if (reducedMotion()) {
            const frame = requestAnimationFrame(() => setValue(target))
            return () => cancelAnimationFrame(frame)
        }
        let frame = 0
        const start = performance.now() + delay
        const step = (now) => {
            const t = Math.min(Math.max((now - start) / duration, 0), 1)
            const eased = 1 - (1 - t) ** 3
            setValue(Math.round(target * eased))
            if (t < 1) frame = requestAnimationFrame(step)
        }
        frame = requestAnimationFrame(step)
        return () => cancelAnimationFrame(frame)
    }, [target, active, duration, delay])

    return value
}
