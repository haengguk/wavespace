import { useEffect, useState } from 'react'

const reducedMotion = () => typeof window !== 'undefined'
    && typeof window.matchMedia === 'function'
    && window.matchMedia('(prefers-reduced-motion: reduce)').matches

// active가 되면 0에서 target까지 지수 감속으로 셈. 움직임 줄이기 설정이면 바로 끝값
export default function useCountUp(target, active, duration = 1400) {
    const [value, setValue] = useState(0)

    useEffect(() => {
        if (!active) return undefined
        if (reducedMotion()) {
            const frame = requestAnimationFrame(() => setValue(target))
            return () => cancelAnimationFrame(frame)
        }
        let frame = 0
        const start = performance.now()
        const step = (now) => {
            const t = Math.min((now - start) / duration, 1)
            const eased = t === 1 ? 1 : 1 - 2 ** (-10 * t)
            setValue(Math.round(target * eased))
            if (t < 1) frame = requestAnimationFrame(step)
        }
        frame = requestAnimationFrame(step)
        return () => cancelAnimationFrame(frame)
    }, [target, active, duration])

    return value
}
