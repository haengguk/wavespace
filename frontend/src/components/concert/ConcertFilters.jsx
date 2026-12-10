import { SearchInput, Select } from '../ui'
import { AREAS, PERIODS, areaLabel } from '../../utils/concert'

const AREA_OPTIONS = [{ value: '', label: '전체' }, ...AREAS.map(([value, label]) => ({ value, label }))]

// SEED 필터 칩: 꺼짐은 흰 알약에 뮤트 글자, 켜짐은 코발트 워시. 눌림 영역은 가상 요소로 44px.
// 가상 요소는 1px 테두리 안쪽(34px) 기준이라 위아래 5px씩 확장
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
                        className={`mb-chip mb-tap relative h-9 shrink-0 rounded-full border px-3.5 text-sm font-semibold before:absolute before:inset-x-0 before:-inset-y-[5px] before:content-[''] ${on ? 'border-transparent bg-mb-accent-soft text-mb-accent-text' : 'border-mb-border/80 bg-mb-surface text-mb-text-2 hover:text-mb-text'}`}
                    >
                        {period.label}
                    </button>
                )
            })}
        </div>
    )
}

function ConcertSearch({ value, onChange }) {
    return (
        <SearchInput
            value={value}
            onChange={onChange}
            maxLength={50}
            placeholder="공연명, 출연진"
            label="공연명 또는 출연진 검색"
            formLabel="공연 검색"
            className="w-full md:w-72"
        />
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
