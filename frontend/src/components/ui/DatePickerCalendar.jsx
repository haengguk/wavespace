import { createContext, useCallback, useContext, useLayoutEffect, useState } from 'react'
import { DayPicker } from 'react-day-picker'
import { ko } from 'react-day-picker/locale'
import 'react-day-picker/style.css'
import Select from './Select'

// 열린 목록의 이름. 연도와 월 중 하나만 열림. 달력 안은 목록이 열린 동안에도 눌려, 따로 두면 둘이 겹쳐 열림
const OpenDropdown = createContext([null, () => {}])

// 브라우저 기본 목록 대신 공용 선택 상자. 달력이 최상위 층(popover)에 떠 있어 목록도 그 안에 붙임.
// DayPicker는 <select>의 change 이벤트를 기대하므로 값만 같은 모양으로 전달
function CalendarDropdown({ options = [], value, onChange, disabled, 'aria-label': label }) {
    const [container, setContainer] = useState(null)
    const [openName, setOpenName] = useContext(OpenDropdown)
    const findContainer = useCallback((node) => setContainer(node?.closest('[popover]') ?? null), [])

    return (
        <span ref={findContainer} className="inline-flex">
            <Select
                variant="value"
                compact
                label={label}
                value={String(value)}
                options={options.map((option) => ({ ...option, value: String(option.value) }))}
                onChange={(next) => onChange({ target: { value: next } })}
                disabled={disabled}
                container={container ?? undefined}
                open={openName === label}
                // 다른 목록이 먼저 열렸으면 늦게 온 닫힘 알림이 그것까지 닫지 않게
                onOpenChange={(next) => setOpenName((name) => (next ? label : name === label ? null : name))}
                // 연도에서 월로 바로 옮기면 닫힌 목록이 초점을 자기 단추로 되돌려 새 목록에서 빼앗지 않게
                onCloseAutoFocus={(event) => { if (container?.querySelector('[role="combobox"][aria-expanded="true"]')) event.preventDefault() }}
            />
        </span>
    )
}

const COMPONENTS = { Dropdown: CalendarDropdown }
const LABELS = { labelYearDropdown: () => '연도', labelMonthDropdown: () => '월' }
const FORMATTERS = { formatYearDropdown: (date) => `${date.getFullYear()}년` }

// 무거운 달력 번들은 날짜 선택창을 열 때만 불러오도록 분리
export default function DatePickerCalendar({ selected, onSelect, disabled, startMonth, endMonth, onReady }) {
    const openDropdown = useState(null)

    useLayoutEffect(() => {
        onReady?.()
    }, [onReady])

    return (
        <OpenDropdown value={openDropdown}>
            <DayPicker
                mode="single"
                required
                selected={selected}
                onSelect={onSelect}
                defaultMonth={selected}
                locale={ko}
                disabled={disabled}
                captionLayout="dropdown"
                // 1900년부터라 최근 연도가 맨 위
                reverseYears
                startMonth={startMonth}
                endMonth={endMonth}
                components={COMPONENTS}
                labels={LABELS}
                formatters={FORMATTERS}
            />
        </OpenDropdown>
    )
}
