import { useEffect, useLayoutEffect, useRef } from 'react'
import { pointerFocusProps } from './pointerFocus'

const measure = (button) => ({ x: button.offsetLeft, y: button.offsetTop, width: button.offsetWidth, height: button.offsetHeight })

const place = (indicator, geometry) => {
    indicator.style.opacity = '1'
    indicator.style.width = `${geometry.width}px`
    indicator.style.height = `${geometry.height}px`
    indicator.style.transform = `translate(${geometry.x}px, ${geometry.y}px)`
}

// 고른 칸의 면과 글자. surface는 흰 바탕 위 회색 트랙용.
// ink는 커버 색 바탕용. 반투명 트랙 위에서 흰 면이 묻히지 않도록 선택 칩(chipClass)과 같은 강조 면으로 뒤집고, 초점 테두리는 그 면 안쪽에 강조 글자색으로.
// 진한 면은 스프링이 넘칠 때 트랙 밖으로 나온 부분이 눈에 띄어 트랙 모양으로 자름
const VARIANTS = {
    surface: {
        track: '',
        indicator: 'bg-mb-surface shadow-[0_1px_2px_rgba(0,0,0,0.08),0_2px_8px_-2px_rgba(0,0,0,0.08)]',
        active: 'text-mb-text',
        focus: 'focus-visible:outline-offset-[-2px]',
    },
    ink: {
        track: 'overflow-hidden',
        indicator: 'bg-mb-accent',
        active: 'text-mb-accent-ink focus-visible:outline-mb-accent-ink',
        focus: 'focus-visible:outline-offset-[-4px]',
    },
}

// 화면을 바꾸지 않고 지금 목록을 다르게 보는 선택(정렬 등). 화면 전환인 탭과 구분해 radiogroup
// 면 하나가 고른 칸으로 미끄러져 내려앉음(.mb-seg-indicator, Tabs segment와 같은 방식). 동작 줄이기면 이동 없이 바로 자리
export default function SegmentedControl({ label, items, value, onChange, variant = 'surface', className = '' }) {
    const styles = VARIANTS[variant]
    const refs = useRef([])
    const listRef = useRef(null)
    const indicatorRef = useRef(null)
    const previousIndexRef = useRef(-1)
    const placedRef = useRef('')
    const activeIndex = items.findIndex((item) => item.key === value)

    // 첫 배치는 전환 없이 제자리, 고른 칸이 바뀔 때만 스프링
    useLayoutEffect(() => {
        const indicator = indicatorRef.current
        if (!indicator) return
        const button = refs.current[activeIndex]
        if (!button) {
            indicator.style.opacity = '0'
            previousIndexRef.current = -1
            return
        }
        const previous = previousIndexRef.current
        if (previous !== -1 && previous !== activeIndex) indicator.dataset.dir = 'on'
        else delete indicator.dataset.dir
        const geometry = measure(button)
        place(indicator, geometry)
        placedRef.current = JSON.stringify(geometry)
        previousIndexRef.current = activeIndex
    }, [activeIndex, items])

    // 글꼴 로딩이나 창 크기로 칸 치수가 바뀌면 전환 없이 다시 맞춤. 배치가 그대로면 진행 중인 전환 유지
    useEffect(() => {
        const list = listRef.current
        if (!list) return undefined
        const observer = new ResizeObserver(() => {
            const indicator = indicatorRef.current
            const button = refs.current[previousIndexRef.current]
            if (!indicator || !button) return
            const geometry = measure(button)
            if (JSON.stringify(geometry) === placedRef.current) return
            delete indicator.dataset.dir
            place(indicator, geometry)
            placedRef.current = JSON.stringify(geometry)
        })
        observer.observe(list)
        return () => observer.disconnect()
    }, [items])

    const handleKeyDown = (event, index) => {
        const step = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[event.key]
        if (!step) return
        event.preventDefault()
        const next = (index + step + items.length) % items.length
        onChange(items[next].key)
        refs.current[next]?.focus()
    }

    return (
        <div ref={listRef} role="radiogroup" aria-label={label} {...pointerFocusProps} className={`relative flex gap-1 rounded-[10px] bg-mb-surface-2 p-1 ${className}`}>
            <span aria-hidden="true" className={`pointer-events-none absolute inset-0 rounded-[10px] ${styles.track}`}>
                <span ref={indicatorRef} className={`mb-seg-indicator absolute left-0 top-0 rounded-lg ${styles.indicator} opacity-0`} />
            </span>
            {items.map((item, index) => {
                const active = item.key === value
                return (
                    <button
                        key={item.key}
                        ref={(node) => { refs.current[index] = node }}
                        type="button"
                        role="radio"
                        aria-checked={active}
                        tabIndex={active ? 0 : -1}
                        onClick={() => onChange(item.key)}
                        onKeyDown={(event) => handleKeyDown(event, index)}
                        className={`relative flex-1 whitespace-nowrap rounded-lg px-3 py-1.5 text-sm font-semibold transition-colors ${styles.focus} before:absolute before:-inset-y-1.5 before:inset-x-0 before:content-[''] ${active ? styles.active : 'text-mb-text-2 hover:text-mb-text'}`}
                    >
                        {item.label}
                    </button>
                )
            })}
        </div>
    )
}
