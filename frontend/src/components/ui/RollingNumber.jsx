import { useState } from 'react'

const CARRY_DELAY_MS = 40

function slotsOf(text, previous) {
    const chars = [...text]
    const before = previous == null ? null : [...previous]
    const slots = chars.map((char, index) => {
        const place = chars.length - 1 - index
        const old = before ? before[before.length - 1 - place] : undefined
        return { char, old, changed: before !== null && old !== char }
    })
    // 오른쪽(낮은 자리)에서 바뀐 자리 수만큼 윗자리가 늦게 구른다
    let changedBelow = 0
    for (let i = slots.length - 1; i >= 0; i -= 1) {
        slots[i].delay = slots[i].changed ? changedBelow * CARRY_DELAY_MS : 0
        if (slots[i].changed) changedBelow += 1
    }
    return slots
}

// 값이 바뀔 때 바뀐 자리만 위아래로 구르는 숫자 드럼. 첫 렌더에는 움직이지 않는다.
export default function RollingNumber({ value }) {
    const text = String(value)
    const [state, setState] = useState({ shown: text, previous: null, tick: 0 })
    if (state.shown !== text) {
        setState({ shown: text, previous: state.shown, tick: state.tick + 1 })
    }

    const before = state.previous
    const dir = before !== null && Number(text) < Number(before) ? -1 : 1
    const slots = slotsOf(text, before)

    return (
        <span className="inline-block">
            <span className="inline-block">
                {slots.map((slot, index) => {
                    const key = `${slots.length - index}-${slot.changed ? state.tick : 0}`
                    if (!slot.changed) return <span key={key} className="mb-drum"><span className="inline-block">{slot.char}</span></span>
                    const style = { '--dir': dir, '--delay': `${slot.delay}ms` }
                    return (
                        <span key={key} className={`mb-drum ${slot.old === undefined ? 'mb-drum-grow' : ''}`} style={style}>
                            {slot.old !== undefined && <span className="mb-drum-out" aria-hidden="true">{slot.old}</span>}
                            <span className="mb-drum-in">{slot.char}</span>
                        </span>
                    )
                })}
            </span>
        </span>
    )
}
