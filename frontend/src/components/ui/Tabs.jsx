import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { pointerFocusProps } from './pointerFocus'
import { tabId } from './tabIds'

function measure(tab, list, underline, inset = 0) {
    if (underline) {
        return { left: tab.offsetLeft + inset, right: list.clientWidth - tab.offsetLeft - tab.offsetWidth + inset }
    }
    return { x: tab.offsetLeft, y: tab.offsetTop, width: tab.offsetWidth, height: tab.offsetHeight }
}

// variant "underline": 목록·프로필·아티스트 상세 탭, "segment": 묶음 선택.
// fill: true는 모든 폭에서 균등 분할, "mobile"은 모바일(<md)만 균등 분할하고 데스크톱은 콘텐츠 폭 유지
// size "lg"는 큰 세그먼트(칸 높이 34px, 좌우 22px)
// tight: 밑줄이 글자 폭만 한 좁은 밑줄 탭(커뮤니티 정렬). 좌우 8px은 눌림 영역이고 아래 선은 감싼 쪽이 그림
// 항목의 count는 라벨 옆 뮤트 숫자. 0이거나 아직 모르면 생략
export default function Tabs({ items, value, onChange, variant = 'underline', label, idBase, fill = false, size = 'md', tight = false, className = '' }) {
    const refs = useRef([])
    const listRef = useRef(null)
    const indicatorRef = useRef(null)
    const placeRef = useRef(null)
    const previousIndexRef = useRef(-1)
    const placedRef = useRef('')
    const activeIndexRef = useRef(-1)
    const [fadeRight, setFadeRight] = useState(false)
    const underline = variant !== 'segment'
    const inset = tight ? 8 : 0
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
            const geometry = measure(tab, list, underline, inset)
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
        if (underline && list.scrollWidth > list.clientWidth) {
            const tab = refs.current[activeIndex]
            if (tab) {
                const tabLeft = tab.offsetLeft
                const tabRight = tabLeft + tab.offsetWidth
                if (tabLeft < list.scrollLeft) list.scrollLeft = tabLeft
                else if (tabRight > list.scrollLeft + list.clientWidth) list.scrollLeft = tabRight - list.clientWidth
            }
        }
    }, [activeIndex, underline, inset, items])

    // 글꼴 로딩이나 창 크기로 탭 치수가 바뀌면 전환 없이 다시 맞춘다. 가로 스크롤 가능 시 오른쪽 페이드 힌트 갱신
    useEffect(() => {
        const list = listRef.current
        if (!list) return undefined
        const updateFade = () => {
            if (!underline) {
                setFadeRight(false)
                return
            }
            // 폭이 막 바뀐 순간의 옛 밑줄이나 끝을 넘는 스프링도 scrollWidth를 늘리므로, 밑줄을 뺀 마지막 탭의 끝으로 판단
            const last = refs.current[items.length - 1]
            setFadeRight(Boolean(last) && last.offsetLeft + last.offsetWidth - list.clientWidth - list.scrollLeft > 4)
        }
        updateFade()
        const observer = new ResizeObserver(() => {
            updateFade()
            const tab = refs.current[activeIndexRef.current]
            if (!tab) return
            if (JSON.stringify(measure(tab, list, underline, inset)) !== placedRef.current) placeRef.current?.(false)
        })
        observer.observe(list)
        refs.current.forEach((tab) => tab && observer.observe(tab))
        list.addEventListener('scroll', updateFade, { passive: true })
        return () => {
            observer.disconnect()
            list.removeEventListener('scroll', updateFade)
        }
    }, [underline, inset, items])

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

    // fill도 360px·200% 확대처럼 칸이 글자보다 좁아지면 자르지 않고 가로로 넘김. 스크롤바를 숨겨 밑줄 스프링이 끝을 넘는 순간에도 막대가 보이지 않음
    const segmentWidth = fullFill ? 'flex w-full' : mobileFill ? 'flex w-full md:inline-flex md:w-auto' : 'inline-flex'
    const wrapper = variant === 'segment'
        ? `relative ${segmentWidth} gap-1 rounded-[10px] bg-mb-surface-2 p-1`
        : `relative flex overflow-x-auto mb-scrollbar-none ${fadeRight ? '[mask-image:linear-gradient(to_right,#000_calc(100%-24px),transparent)]' : ''} ${tight ? '-mx-2 gap-1' : 'border-b border-mb-border'}`

    return (
        <div ref={listRef} role="tablist" aria-label={label} {...(variant === 'segment' ? pointerFocusProps : {})} className={`${wrapper} ${className}`}>
            {variant === 'segment' && (
                <span
                    ref={indicatorRef}
                    aria-hidden="true"
                    className="mb-seg-indicator pointer-events-none absolute left-0 top-0 rounded-lg bg-mb-surface shadow-[0_1px_2px_rgba(0,0,0,0.08),0_2px_8px_-2px_rgba(0,0,0,0.08)] opacity-0"
                />
            )}
            {items.map((item, index) => {
                const active = item.key === value
                // fill 칸은 똑같이 나누되 글자 폭 아래로는 줄지 않음
                const underlineSize = tight ? 'shrink-0 px-2' : fullFill
                    ? 'min-w-fit flex-1 whitespace-nowrap px-1 sm:px-2'
                    : mobileFill
                        ? 'min-w-fit flex-1 whitespace-nowrap px-1 md:flex-none md:shrink-0 md:px-5'
                        : 'shrink-0 px-4'
                // 휴대폰에서 폭을 채우는 칸은 좌우 여백을 줄여 320px에서도 넘치지 않게
                const segmentSize = `${size === 'lg' ? `h-[34px] ${mobileFill ? 'px-2 md:px-[22px]' : 'px-[22px]'}` : 'px-4 py-1.5'} ${fullFill ? 'flex-1' : mobileFill ? 'flex-1 md:flex-none' : ''}`
                const style = variant === 'segment'
                    ? `relative whitespace-nowrap rounded-lg ${segmentSize} text-sm font-semibold before:absolute before:-inset-y-1.5 before:inset-x-0 before:content-[''] ${active ? 'text-mb-text' : 'text-mb-text-2 hover:text-mb-text'}`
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
                        {item.count > 0 && <span className="font-medium tabular-nums text-mb-text-2">{` ${item.count.toLocaleString()}`}</span>}
                    </button>
                )
            })}
            {underline && (
                <span
                    ref={indicatorRef}
                    aria-hidden="true"
                    className="mb-tab-indicator pointer-events-none absolute bottom-0 h-[2px] bg-mb-accent opacity-0"
                />
            )}
        </div>
    )
}
