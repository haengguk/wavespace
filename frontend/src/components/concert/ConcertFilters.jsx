import { useEffect, useRef, useState } from 'react'
import { Search } from 'lucide-react'
import { Select } from '../ui'
import { AREAS, PERIODS, areaLabel } from '../../utils/concert'

const AREA_OPTIONS = [{ value: '', label: '전체' }, ...AREAS.map(([value, label]) => ({ value, label }))]

// SEED 필터 칩: 꺼짐은 흰 알약에 뮤트 글자, 켜짐은 코발트 워시. 눌림 영역은 가상 요소로 44px
function PeriodChips({ value, onChange }) {
    return (
        <div role="group" aria-label="기간" className="flex gap-1.5">
            {PERIODS.map((period) => {
                const on = period.key === value
                return (
                    <button
                        key={period.key}
                        type="button"
                        aria-pressed={on}
                        onClick={() => onChange(period.key)}
                        className={`mb-chip relative h-9 shrink-0 rounded-full px-3.5 text-sm font-semibold before:absolute before:inset-x-0 before:-inset-y-1 before:content-[''] ${on ? 'bg-mb-accent-soft text-mb-accent-text' : 'bg-mb-surface text-mb-text-2 hover:text-mb-text'}`}
                    >
                        {period.label}
                    </button>
                )
            })}
        </div>
    )
}

// 검색어는 입력을 멈춘 뒤 주소에 반영. 다른 곳(초기화·뒤로 가기)에서 주소가 바뀌면 입력칸도 따라감
function ConcertSearch({ value, onChange }) {
    const [input, setInput] = useState(value)
    const [syncedValue, setSyncedValue] = useState(value)
    const timerRef = useRef(null)

    if (value !== syncedValue) {
        setSyncedValue(value)
        setInput(value)
    }

    useEffect(() => () => clearTimeout(timerRef.current), [])

    const commit = (next) => {
        clearTimeout(timerRef.current)
        onChange(next.trim())
    }

    return (
        <form
            role="search"
            aria-label="공연 검색"
            onSubmit={(event) => {
                event.preventDefault()
                commit(input)
            }}
            className="relative w-full md:w-72"
        >
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-mb-text-2" aria-hidden="true" />
            <input
                type="search"
                value={input}
                maxLength={50}
                onChange={(event) => {
                    const next = event.target.value
                    setInput(next)
                    clearTimeout(timerRef.current)
                    timerRef.current = setTimeout(() => onChange(next.trim()), 400)
                }}
                placeholder="공연명, 출연진"
                aria-label="공연명 또는 출연진 검색"
                className="h-11 w-full rounded-lg bg-mb-surface pl-9 pr-3 text-base text-mb-text placeholder:text-mb-text-2 md:text-body"
            />
        </form>
    )
}

export default function ConcertFilters({ query, period, area, onChange }) {
    return (
        <div className="flex flex-col gap-3 md:flex-row md:items-center md:gap-4">
            <ConcertSearch value={query} onChange={(next) => onChange({ q: next })} />
            <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
                <PeriodChips value={period} onChange={(next) => onChange({ period: next })} />
                <Select
                    label="지역"
                    value={area}
                    display={area ? areaLabel(area) : '전체'}
                    options={AREA_OPTIONS}
                    onChange={(next) => onChange({ area: next })}
                    className="-ml-1"
                />
            </div>
        </div>
    )
}
