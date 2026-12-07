import { useState } from 'react'

const BURST_DOTS = [0, 60, 120, 180, 240, 300]

// 꺼짐 → 켜짐은 눌렸다 튀어 오르며 버스트를, 켜짐 → 꺼짐은 작게 꺼진다. 처음 상태에서는 움직이지 않는다.
export default function LikeIcon({ icon, liked, hideWhenOff = false, className = '' }) {
    const [previous, setPrevious] = useState(Boolean(liked))
    const [burst, setBurst] = useState(0)
    const [changed, setChanged] = useState(false)
    const Glyph = icon
    const on = Boolean(liked)
    if (previous !== on) {
        setPrevious(on)
        setChanged(true)
        if (on) setBurst((count) => count + 1)
    }

    if (hideWhenOff && !on) return null
    const motion = !changed ? '' : on ? 'mb-heart-on' : 'mb-heart-off'
    return (
        <span className="relative inline-flex">
            <Glyph
                aria-hidden="true"
                className={`${className} ${on ? 'fill-current' : ''} ${motion}`}
            />
            {on && burst > 0 && (
                <span key={burst} className="mb-burst" aria-hidden="true">
                    {BURST_DOTS.map((angle) => <i key={angle} style={{ '--angle': `${angle}deg` }} />)}
                </span>
            )}
        </span>
    )
}
