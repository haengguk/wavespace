import { lazy, Suspense, useCallback, useEffect, useId, useRef, useState } from 'react'
import { CalendarDays, ChevronDown } from 'lucide-react'
import { formatListenDate } from '../../utils/listenDate'
import Button from './Button'
import { chipClass } from './chipClass'

const loadCalendar = () => import('./DatePickerCalendar')
const DatePickerCalendar = lazy(loadCalendar)
const preloadCalendar = () => {
    loadCalendar()
}

const GAP = 6
const EDGE = 8

// ISO 문자열을 Date로 바로 해석하면 시간대에 따라 하루가 밀려 연·월·일을 쪼개 현지 날짜로 만듦
const toDate = (iso) => {
    if (!iso) return undefined
    const [year, month, day] = iso.split('-').map(Number)
    return new Date(year, month - 1, day)
}

const toIso = (date) => [
    date.getFullYear(),
    String(date.getMonth() + 1).padStart(2, '0'),
    String(date.getDate()).padStart(2, '0'),
].join('-')

const FIELD = 'flex h-11 min-w-0 items-center justify-between gap-2 rounded-xl border border-mb-input-border bg-mb-surface px-3.5 text-body tabular-nums text-mb-text hover:border-mb-text-2'

// 값은 YYYY-MM-DD 문자열. 달력은 대화상자 위 최상위 층(popover)에 띄워 대화상자 스크롤에 잘리지 않음
// chip이면 입력칸 대신 알약 단추. text는 날짜 대신 보일 문구, clearLabel·onClear는 달력 아래 값을 비우는 단추
export default function DatePickerField({ id, value, onChange, min, max, disabled = false, chip = false, text, clearLabel, onClear, className = '', 'aria-label': ariaLabel }) {
    const popoverId = useId()
    const buttonRef = useRef(null)
    const popoverRef = useRef(null)
    const openRef = useRef(false)
    const [opened, setOpened] = useState(false)
    const [popoverOpen, setPopoverOpen] = useState(false)
    const selected = toDate(value)
    const shownText = text ?? formatListenDate(value)

    // 최상위 층은 기준 요소가 없어 열 때마다 단추 아래(자리가 모자라면 위)에 직접 배치.
    // 가상 키보드로 보이는 높이가 줄면 달력이 잘리지 않도록 높이 상한을 보이는 영역 기준으로 다시 지정
    const place = useCallback(() => {
        const button = buttonRef.current
        const popover = popoverRef.current
        if (!button || !popover) return
        const rect = button.getBoundingClientRect()
        const viewportH = window.visualViewport?.height ?? window.innerHeight
        const viewportW = window.visualViewport?.width ?? window.innerWidth
        popover.style.maxHeight = `${viewportH - EDGE * 2}px`
        const { offsetWidth: width, offsetHeight: height } = popover
        const below = rect.bottom + GAP
        const top = below + height <= viewportH - EDGE ? below : Math.max(EDGE, rect.top - GAP - height)
        const left = Math.min(Math.max(EDGE, rect.left), Math.max(EDGE, viewportW - width - EDGE))
        popover.style.top = `${top}px`
        popover.style.left = `${left}px`
    }, [])

    useEffect(() => {
        if (!popoverOpen) return undefined
        const vp = window.visualViewport
        window.addEventListener('resize', place)
        window.addEventListener('scroll', place, true)
        vp?.addEventListener('resize', place)
        return () => {
            window.removeEventListener('resize', place)
            window.removeEventListener('scroll', place, true)
            vp?.removeEventListener('resize', place)
        }
    }, [popoverOpen, place])

    // 열리면 선택한 날(없으면 오늘·첫 선택 가능 날)로 초점 이동. 달력은 처음 열 때 늦게 불러와 준비 완료 시점에도 한 번 더 시도
    const focusDay = useCallback(() => {
        const popover = popoverRef.current
        if (!openRef.current || !popover) return
        const day = popover.querySelector('button.rdp-day_button[tabindex="0"]')
            ?? popover.querySelector('button.rdp-day_button:not([disabled])')
        day?.focus({ preventScroll: true })
    }, [])

    const handleReady = useCallback(() => {
        place()
        focusDay()
    }, [place, focusDay])

    const mountPopover = useCallback((node) => {
        popoverRef.current = node
        if (!node) return undefined
        const handleToggle = (event) => {
            const isOpen = event.newState === 'open'
            openRef.current = isOpen
            setPopoverOpen(isOpen)
            if (isOpen) {
                setOpened(true)
                place()
                focusDay()
            }
        }
        node.addEventListener('toggle', handleToggle)
        return () => node.removeEventListener('toggle', handleToggle)
    }, [place, focusDay])

    const select = (date) => {
        if (date) onChange(toIso(date))
        popoverRef.current?.hidePopover()
        buttonRef.current?.focus()
    }

    const clear = () => {
        popoverRef.current?.hidePopover()
        onClear()
    }

    const hidden = [min && { before: toDate(min) }, max && { after: toDate(max) }].filter(Boolean)

    return (
        <>
            <button
                id={id}
                ref={buttonRef}
                type="button"
                popoverTarget={popoverId}
                disabled={disabled}
                onPointerEnter={preloadCalendar}
                onFocus={preloadCalendar}
                aria-label={ariaLabel ? `${ariaLabel}, ${shownText}` : undefined}
                aria-haspopup="dialog"
                className={`${chip ? `${chipClass(false)} gap-1.5` : FIELD} disabled:opacity-50 ${className}`}
            >
                {chip && <CalendarDays className="h-4 w-4 shrink-0" aria-hidden="true" />}
                <span className="truncate whitespace-nowrap">{value ? shownText : '날짜 선택'}</span>
                {chip
                    ? <ChevronDown className="-mr-1 h-4 w-4 shrink-0 text-mb-text-2" aria-hidden="true" />
                    : <CalendarDays className="h-4 w-4 shrink-0 text-mb-text-2" aria-hidden="true" />}
            </button>
            <div
                id={popoverId}
                ref={mountPopover}
                popover="auto"
                role="dialog"
                aria-label="들은 날 선택"
                className="mb-date-popover"
            >
                {opened && (
                    <Suspense fallback={<div className="h-[300px] w-[280px]" aria-busy="true" />}>
                        <DatePickerCalendar
                            selected={selected}
                            onSelect={select}
                            disabled={hidden}
                            startMonth={toDate(min)}
                            endMonth={toDate(max)}
                            onReady={handleReady}
                        />
                    </Suspense>
                )}
                {opened && onClear && (
                    <div className="mt-2 border-t border-mb-border pt-2">
                        <Button variant="ghost" size="sm" className="w-full" onClick={clear}>{clearLabel}</Button>
                    </div>
                )}
            </div>
        </>
    )
}
