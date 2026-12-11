import { FilterBar, SearchInput, SegmentedControl, Select } from '../ui'
import { chipClass } from '../ui/chipClass'
import { AREAS, PERIOD_OPTIONS, STATUS_TABS } from '../../utils/concert'

const AREA_OPTIONS = [{ value: '', label: '전체' }, ...AREAS.map(([value, label]) => ({ value, label }))]

// 좁은 화면은 검색 → 상태 → 가로로 넘기는 알약 줄, lg부터 모두 한 줄
export default function ConcertFilters({ filters, onChange, onReset }) {
    return (
        <div className="flex flex-col gap-3 sm:flex-row sm:flex-wrap sm:items-center sm:gap-x-2">
            <SearchInput
                value={filters.q}
                onChange={(q) => onChange({ q })}
                maxLength={50}
                placeholder="공연명, 출연진"
                label="공연명 또는 출연진 검색"
                formLabel="공연 검색"
                className="w-full sm:w-60"
            />
            <SegmentedControl label="공연 상태" items={STATUS_TABS} value={filters.status} onChange={(status) => onChange({ status })} className="sm:shrink-0" />
            <FilterBar className="sm:basis-full lg:flex-1 lg:basis-0" onReset={onReset}>
                {/* 켜고 끄는 조건 하나라 목록을 열지 않고 알약 자체를 누름(SEED 토글 칩) */}
                <button
                    type="button"
                    aria-pressed={filters.foreign}
                    onClick={() => onChange({ foreign: !filters.foreign })}
                    className={chipClass(filters.foreign)}
                >
                    내한 공연
                </button>
                <Select variant="filter" label="기간" value={filters.period} options={PERIOD_OPTIONS} onChange={(period) => onChange({ period })} />
                <Select variant="filter" label="지역" value={filters.area} options={AREA_OPTIONS} onChange={(area) => onChange({ area })} />
            </FilterBar>
        </div>
    )
}
