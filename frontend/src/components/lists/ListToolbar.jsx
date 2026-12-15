import { LayoutGrid, List } from 'lucide-react'
import { FilterBar, Select } from '../ui'
import { ITEM_SORTS, ITEM_TYPES, genreValueOf } from './listItemUtils'

const toOptions = (items) => items.map((item) => ({ value: item.key, label: item.label }))

const SORT_OPTIONS = toOptions(ITEM_SORTS)
const TYPE_OPTIONS = toOptions(ITEM_TYPES)

// 연대마다 '연대 전체' 다음에 그 안의 연도를 최근 순으로 이어 붙인 한 줄 목록
const yearOptionsOf = (years) => [
    { value: '', label: '전체' },
    ...years.flatMap(({ decade, years: decadeYears }) => [
        { value: `${decade}s`, label: `${decade}년대 전체` },
        ...decadeYears.map((year) => ({ value: String(year), label: `${year}년` })),
    ]),
]

const VIEWS = [
    { key: 'grid', label: '격자로 보기', icon: <LayoutGrid className="h-5 w-5" aria-hidden="true" /> },
    { key: 'rows', label: '목록으로 보기', icon: <List className="h-5 w-5" aria-hidden="true" /> },
]

// 리스트 항목의 조건 줄과 보기 전환. 좁은 화면은 알약만 가로로 넘기고 보기 전환은 오른쪽 끝에 고정
export default function ListToolbar({ filters, genres, years, onChange, onReset, view, onView }) {
    return (
        <div className="flex items-start sm:gap-2">
            <FilterBar className="min-w-0 flex-1 max-sm:mr-0 max-sm:pr-1" onReset={onReset}>
                <Select variant="sort" label="정렬" value={filters.sort} options={SORT_OPTIONS} onChange={(value) => onChange('sort', value)} />
                <Select variant="filter" label="종류" value={filters.type} options={TYPE_OPTIONS} onChange={(value) => onChange('type', value)} />
                <Select
                    variant="filter"
                    label="장르"
                    value={genreValueOf(genres, filters.genre)}
                    options={[{ value: '', label: '전체' }, ...genres]}
                    onChange={(value) => onChange('genre', value)}
                    disabled={genres.length === 0}
                />
                <Select
                    variant="filter"
                    label="발매 연도"
                    value={filters.year}
                    display={filters.year.endsWith('s') ? `${filters.year.slice(0, -1)}년대` : undefined}
                    options={yearOptionsOf(years)}
                    onChange={(value) => onChange('year', value)}
                    disabled={years.length === 0}
                />
            </FilterBar>

            {/* 36px 알약과 44px 단추의 가운데 선을 맞춤 */}
            <div role="group" aria-label="보기 방식" className="-my-1 -mr-3 flex shrink-0">
                {VIEWS.map(({ key, label, icon }) => (
                    <button
                        key={key}
                        type="button"
                        onClick={() => onView(key)}
                        aria-pressed={view === key}
                        aria-label={label}
                        className={`mb-press flex h-11 w-11 items-center justify-center rounded-lg ${view === key ? 'text-mb-accent-text' : 'text-mb-text-2 hover:bg-mb-surface-2 hover:text-mb-text'}`}
                    >
                        {icon}
                    </button>
                ))}
            </div>
        </div>
    )
}
