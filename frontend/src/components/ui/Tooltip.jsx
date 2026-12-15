import { useEffect, useRef, useState } from 'react'

const OPEN_DELAY_MS = 400
// 한 툴팁을 닫은 직후 옆 버튼으로 옮기면 기다리지 않고 바로 보여 줌
const WARM_MS = 500

let lastClosedAt = 0

const isKeyboardFocus = (target) => {
    try {
        return target.matches(':focus-visible')
    } catch {
        return false
    }
}

// 글자 없는 버튼 하나를 감싸 같은 문구의 이름표를 띄움. 문구는 버튼의 aria-label과 같아야 하고, 이름표 자체는 낭독기에서 숨김.
// 포인터는 400ms 뒤, 키보드 초점은 바로. 터치는 띄우지 않음(이름은 aria-label이 전함).
// side='top'은 화면 아래에 붙은 막대, align='end'는 화면 오른쪽 끝 단추용. muted는 단추가 연 판이 떠 있는 동안 그 위를 가리지 않게 숨김
export default function Tooltip({ label, tone = 'body', side = 'bottom', align = 'center', muted = false, className = '', children }) {
    const [open, setOpen] = useState(false)
    const timerRef = useRef(0)

    const show = (delay) => {
        clearTimeout(timerRef.current)
        if (delay <= 0) setOpen(true)
        else timerRef.current = setTimeout(() => setOpen(true), delay)
    }

    const hide = () => {
        clearTimeout(timerRef.current)
        setOpen((was) => {
            if (was) lastClosedAt = Date.now()
            return false
        })
    }

    useEffect(() => () => clearTimeout(timerRef.current), [])

    useEffect(() => {
        if (!open) return undefined
        const onKeyDown = (event) => {
            if (event.key === 'Escape') hide()
        }
        document.addEventListener('keydown', onKeyDown)
        return () => document.removeEventListener('keydown', onKeyDown)
    }, [open])

    const tipStyle = tone === 'cover'
        ? { '--mb-tip-bg': 'var(--mb-head-btn)', '--mb-tip-ink': 'var(--mb-head-btn-ink)' }
        : undefined

    return (
        <span
            className={`relative inline-flex ${className}`}
            onPointerEnter={(event) => {
                if (event.pointerType === 'touch') return
                show(Date.now() - lastClosedAt < WARM_MS ? 0 : OPEN_DELAY_MS)
            }}
            onPointerLeave={hide}
            onPointerDown={hide}
            onFocus={(event) => {
                if (isKeyboardFocus(event.target)) show(0)
            }}
            onBlur={hide}
        >
            {children}
            <span aria-hidden="true" className="mb-tooltip" data-side={side} data-align={align} data-open={(open && !muted) || undefined} style={tipStyle}>
                {label}
            </span>
        </span>
    )
}
