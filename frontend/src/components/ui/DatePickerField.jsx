import { useId, useRef } from 'react'
import { CalendarDays } from 'lucide-react'
import { DayPicker } from 'react-day-picker'
import { ko } from 'react-day-picker/locale'
import 'react-day-picker/style.css'
import { formatListenDate } from '../../utils/listenDate'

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

// 값은 YYYY-MM-DD 문자열. 달력은 대화상자 위 최상위 층(popover)에 띄워 대화상자 스크롤에 잘리지 않음
export default function DatePickerField({ id, value, onChange, min, max, disabled = false, className = '', 'aria-label': ariaLabel }) {
    const popoverId = useId()
    const buttonRef = useRef(null)
    const popoverRef = useRef(null)
    const selected = toDate(value)

    // 최상위 층은 기준 요소가 없어 열 때마다 단추 아래(자리가 모자라면 위)에 직접 배치
    const place = () => {
        const button = buttonRef.current
        const popover = popoverRef.current
        if (!button || !popover) return
        const rect = button.getBoundingClientRect()
        const { offsetWidth: width, offsetHeight: height } = popover
        const below = rect.bottom + GAP
        const top = below + height <= window.innerHeight - EDGE ? below : Math.max(EDGE, rect.top - GAP - height)
        const left = Math.min(Math.max(EDGE, rect.left), window.innerWidth - width - EDGE)
        popover.style.top = `${top}px`
        popover.style.left = `${left}px`
    }

    const mountPopover = (node) => {
        popoverRef.current = node
        if (!node) return undefined
        const handleToggle = (event) => {
            if (event.newState === 'open') place()
        }
        node.addEventListener('toggle', handleToggle)
        return () => node.removeEventListener('toggle', handleToggle)
    }

    const select = (date) => {
        if (date) onChange(toIso(date))
        popoverRef.current?.hidePopover()
        buttonRef.current?.focus()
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
                aria-label={ariaLabel ? `${ariaLabel}, ${formatListenDate(value)}` : undefined}
                aria-haspopup="dialog"
                className={`flex h-11 min-w-0 items-center justify-between gap-2 rounded-lg border border-mb-input-border bg-mb-surface px-3 text-body tabular-nums text-mb-text hover:border-mb-text-2 disabled:opacity-50 ${className}`}
            >
                <span>{value ? formatListenDate(value) : '날짜 선택'}</span>
                <CalendarDays className="h-4 w-4 shrink-0 text-mb-text-2" aria-hidden="true" />
            </button>
            <div
                id={popoverId}
                ref={mountPopover}
                popover="auto"
                role="dialog"
                aria-label="들은 날 선택"
                className="mb-date-popover"
            >
                <DayPicker
                    mode="single"
                    required
                    selected={selected}
                    onSelect={select}
                    defaultMonth={selected}
                    locale={ko}
                    disabled={hidden}
                    captionLayout="dropdown"
                    startMonth={toDate(min)}
                    endMonth={toDate(max)}
                />
            </div>
        </>
    )
}
