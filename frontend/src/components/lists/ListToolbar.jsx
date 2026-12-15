import { LayoutGrid, List } from 'lucide-react'
import { FilterBar, Select } from '../ui'
import { ITEM_SORTS, ITEM_TYPES, genreValueOf, yearLabel } from './listItemUtils'

const toOptions = (items) => items.map((item) => ({ value: item.key, label: item.label }))

const SORT_OPTIONS = toOptions(ITEM_SORTS)
const TYPE_OPTIONS = toOptions(ITEM_TYPES)

const withAll = (options) => [{ value: '', label: '전체' }, ...options]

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
                    options={withAll(genres)}
                    onChange={(value) => onChange('genre', value)}
                    disabled={genres.length === 0}
                />
                <Select
                    variant="filter"
                    label="발매 연도"
                    value={filters.year}
                    // 예전 주소의 '2018'처럼 목록에 없는 값도 글자로 보임
                    display={filters.year ? yearLabel(filters.year) : undefined}
                    options={withAll(years)}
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
