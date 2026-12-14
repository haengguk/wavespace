import { useEffect, useState } from 'react'

const clamp = (value, min, max) => Math.min(Math.max(value, min), max)

const evenIndex = (ratio, count) => Math.floor(ratio * count)

// 차트 하나가 탭 한 칸. 초점이 들어오면 마지막 칸부터, 화살표·Home·End로 옮기고 Esc로 닫음.
// 마우스는 올린 자리, 터치는 누른 자리. 바깥을 누르면 닫음.
// indexAt(ratio, count): 가로 위치 비율을 칸 번호로 바꿈. 조각 폭이 다른 차트(세그먼트 막대)만 따로 넘김
// focused: 차트에 초점이 있는 동안 참. 이때만 ChartLive로 지금 칸을 읽어 줌
export default function useChartCursor({ count, container, indexAt = evenIndex }) {
    const [active, setActive] = useState(null)
    const [focused, setFocused] = useState(false)
    const shown = active != null && active < count ? active : null

    useEffect(() => {
        if (shown == null) return undefined
        const onOutside = (event) => {
            if (!container?.contains(event.target)) setActive(null)
        }
        document.addEventListener('pointerdown', onOutside)
        return () => document.removeEventListener('pointerdown', onOutside)
    }, [shown, container])

    const pointerIndex = (event) => {
        const rect = event.currentTarget.getBoundingClientRect()
        const ratio = rect.width > 0 ? (event.clientX - rect.left) / rect.width : 0
        return clamp(indexAt(clamp(ratio, 0, 1), count), 0, count - 1)
    }

    const onKeyDown = (event) => {
        if (event.key === 'Escape') {
            setActive(null)
            return
        }
        const current = shown ?? count - 1
        const next = { ArrowRight: current + 1, ArrowLeft: current - 1, Home: 0, End: count - 1 }[event.key]
        if (next === undefined) return
        event.preventDefault()
        setActive(clamp(next, 0, count - 1))
    }

    const targetProps = {
        tabIndex: 0,
        onFocus: () => {
            setFocused(true)
            setActive((current) => current ?? count - 1)
        },
        onBlur: () => {
            setFocused(false)
            setActive(null)
        },
        onKeyDown,
        onPointerMove: (event) => { if (event.pointerType === 'mouse') setActive(pointerIndex(event)) },
        onPointerLeave: (event) => { if (event.pointerType === 'mouse') setActive(null) },
        onPointerDown: (event) => { if (event.pointerType !== 'mouse') setActive(pointerIndex(event)) },
    }

    return { active: shown, targetProps, focused }
}
