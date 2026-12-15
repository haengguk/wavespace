import { useLayoutEffect } from 'react'
import { DayPicker } from 'react-day-picker'
import { ko } from 'react-day-picker/locale'
import 'react-day-picker/style.css'

// 무거운 달력 번들은 날짜 선택창을 열 때만 불러오도록 분리
export default function DatePickerCalendar({ selected, onSelect, disabled, startMonth, endMonth, onReady }) {
    useLayoutEffect(() => {
        onReady?.()
    }, [onReady])

    return (
        <DayPicker
            mode="single"
            required
            selected={selected}
            onSelect={onSelect}
            defaultMonth={selected}
            locale={ko}
            disabled={disabled}
            captionLayout="dropdown"
            startMonth={startMonth}
            endMonth={endMonth}
        />
    )
}
