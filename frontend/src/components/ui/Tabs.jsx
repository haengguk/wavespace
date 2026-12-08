import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { tabId } from './tabIds'

function measure(tab, list, underline) {
    if (underline) {
        return { left: tab.offsetLeft, right: list.clientWidth - tab.offsetLeft - tab.offsetWidth }
    }
    return { x: tab.offsetLeft, y: tab.offsetTop, width: tab.offsetWidth, height: tab.offsetHeight }
}

// variant "underline": 상세 화면 탭, "segment": 정렬·카테고리 같은 묶음 선택.
// fill: true는 모든 폭에서 균등 분할, "mobile"은 모바일(<md)만 균등 분할하고 데스크톱은 콘텐츠 폭 유지
export default function Tabs({ items, value, onChange, variant = 'underline', label, idBase, fill = false, className = '' }) {
    const refs = useRef([])
    const listRef = useRef(null)
    const indicatorRef = useRef(null)
    const placeRef = useRef(null)
    const previousIndexRef = useRef(-1)
    const placedRef = useRef('')
    const activeIndexRef = useRef(-1)
    const [fadeRight, setFadeRight] = useState(false)
    const underline = variant !== 'segment'
    const fullFill = fill === true
    const mobileFill = fill === 'mobile'
    const activeIndex = items.findIndex((item) => item.key === value)

    // 표시자는 하나의 요소다. 첫 배치와 크기 변화에는 전환을 끄고, 탭이 바뀔 때만 진행 방향을 정해 스프링으로 옮긴다.
    useLayoutEffect(() => {
        const indicator = indicatorRef.current
        const list = listRef.current
        if (!indicator || !list) return

        const place = (animate) => {
            const tab = refs.current[activeIndexRef.current]
            if (!tab) {
                indicator.style.opacity = '0'
                previousIndexRef.current = -1
                return
            }
            const geometry = measure(tab, list, underline)
            const previous = previousIndexRef.current
            const current = activeIndexRef.current

            if (animate && previous !== -1 && previous !== current) {
                indicator.dataset.dir = underline ? (current > previous ? 'next' : 'prev') : 'on'
            } else if (!animate || previous === -1) {
                delete indicator.dataset.dir
            }

            indicator.style.opacity = '1'
            if (underline) {
                indicator.style.left = `${geometry.left}px`
                indicator.style.right = `${geometry.right}px`
            } else {
                indicator.style.width = `${geometry.width}px`
                indicator.style.height = `${geometry.height}px`
                indicator.style.transform = `translate(${geometry.x}px, ${geometry.y}px)`
            }
            placedRef.current = JSON.stringify(geometry)
            previousIndexRef.current = current
        }

        activeIndexRef.current = activeIndex
        placeRef.current = place
        place(true)
        if (underline && !fullFill && list.scrollWidth > list.clientWidth) {
            const tab = refs.current[activeIndex]
            if (tab) {
                const tabLeft = tab.offsetLeft
                const tabRight = tabLeft + tab.offsetWidth
                if (tabLeft < list.scrollLeft) list.scrollLeft = tabLeft
                else if (tabRight > list.scrollLeft + list.clientWidth) list.scrollLeft = tabRight - list.clientWidth
            }
        }
    }, [activeIndex, underline, fullFill, items])

    // 글꼴 로딩이나 창 크기로 탭 치수가 바뀌면 전환 없이 다시 맞춘다. 가로 스크롤 가능 시 오른쪽 페이드 힌트 갱신
    useEffect(() => {
        const list = listRef.current
        if (!list) return undefined
        const updateFade = () => {
            if (!underline || fullFill) {
                setFadeRight(false)
                return
            }
            setFadeRight(list.scrollWidth - list.clientWidth - list.scrollLeft > 4)
        }
        updateFade()
        const observer = new ResizeObserver(() => {
            updateFade()
            const tab = refs.current[activeIndexRef.current]
            if (!tab) return
            if (JSON.stringify(measure(tab, list, underline)) !== placedRef.current) placeRef.current?.(false)
        })
        observer.observe(list)
        refs.current.forEach((tab) => tab && observer.observe(tab))
        list.addEventListener('scroll', updateFade, { passive: true })
        return () => {
            observer.disconnect()
            list.removeEventListener('scroll', updateFade)
        }
    }, [underline, fullFill, items])

    const handleKeyDown = (event, index) => {
        if (!['ArrowRight', 'ArrowLeft', 'Home', 'End'].includes(event.key)) return
        event.preventDefault()
        let next
        if (event.key === 'Home') next = 0
        else if (event.key === 'End') next = items.length - 1
        else next = (index + (event.key === 'ArrowRight' ? 1 : -1) + items.length) % items.length
        onChange(items[next].key)
        refs.current[next]?.focus()
    }

    // fill은 끝 탭이 줄 끝에 붙어 밑줄 스프링이 넘치는 순간 가로 스크롤바가 잠깐 생김. 탭이 줄을 나눠 가져 스크롤이 필요 없으므로 잘라냄
    const overflowClass = fullFill ? 'overflow-hidden' : mobileFill ? 'max-md:overflow-hidden md:overflow-x-auto md:mb-scrollbar-none' : 'overflow-x-auto mb-scrollbar-none'
    const wrapper = variant === 'segment'
        ? 'relative inline-flex gap-1 rounded-lg bg-mb-surface-2 p-1 ring-1 ring-black/[0.05]'
        : `relative flex ${overflowClass} ${fadeRight ? '[mask-image:linear-gradient(to_right,#000_calc(100%-24px),transparent)]' : ''} border-b border-mb-border`

    return (
        <div ref={listRef} role="tablist" aria-label={label} className={`${wrapper} ${className}`}>
            {variant === 'segment' && (
                <span
                    ref={indicatorRef}
                    aria-hidden="true"
                    className="mb-seg-indicator pointer-events-none absolute left-0 top-0 rounded-md border border-black/[0.08] bg-mb-surface shadow-[0_1px_2px_rgba(23,22,20,0.06)] opacity-0"
                />
            )}
            {items.map((item, index) => {
                const active = item.key === value
                const underlineSize = fullFill
                    ? 'min-w-0 flex-1 whitespace-nowrap px-1 sm:px-2'
                    : mobileFill
                        ? 'min-w-0 flex-1 whitespace-nowrap px-1 md:flex-none md:shrink-0 md:px-5'
                        : 'shrink-0 px-4'
                const style = variant === 'segment'
                    ? `relative rounded-md px-4 py-1.5 text-sm font-semibold before:absolute before:-inset-y-1.5 before:inset-x-0 before:content-[''] ${active ? 'text-mb-text' : 'text-mb-text-2 hover:text-mb-text'}`
                    : `${underlineSize} py-3 text-title font-semibold ${active ? 'text-mb-accent-text' : 'text-mb-text-2 hover:text-mb-text'}`
                return (
                    <button
                        key={item.key}
                        ref={(node) => { refs.current[index] = node }}
                        type="button"
                        role="tab"
                        id={idBase ? tabId(idBase, item.key) : undefined}
                        aria-controls={idBase ? `${idBase}-panel` : undefined}
                        aria-selected={active}
                        tabIndex={active ? 0 : -1}
                        onClick={() => onChange(item.key)}
                        onKeyDown={(event) => handleKeyDown(event, index)}
                        className={`transition-colors focus-visible:outline-offset-[-2px] ${style}`}
                    >
                        {item.label}
                    </button>
                )
            })}
            {underline && (
                <span
                    ref={indicatorRef}
                    aria-hidden="true"
                    className="mb-tab-indicator pointer-events-none absolute bottom-0 h-[3px] bg-mb-accent opacity-0"
                />
            )}
        </div>
    )
}
