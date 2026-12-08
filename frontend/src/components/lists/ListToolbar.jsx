import { LayoutGrid, List } from 'lucide-react'
import { Select } from '../ui'
import { ITEM_SORTS, ITEM_TYPES } from './listItemUtils'

const yearLabel = (year) => (year === 'all' ? '전체' : year.endsWith('s') ? `${year.slice(0, -1)}년대` : year)

const toOptions = (items) => items.map((item) => ({ value: item.key, label: item.label }))

// 연대마다 '연대 전체' 다음에 그 안의 연도를 최근 순으로 이어 붙인 한 줄 목록
const yearOptionsOf = (years) => [
    { value: 'all', label: '전체' },
    ...years.flatMap(({ decade, years: decadeYears }) => [
        { value: `${decade}s`, label: `${decade}년대 전체` },
        ...decadeYears.map((year) => ({ value: String(year), label: `${year}년` })),
    ]),
]

const VIEW_BUTTON = 'mb-press flex h-11 w-11 items-center justify-center rounded-lg'

// 리스트 항목 막대: 모바일은 1줄 가로 스크롤 필터 + 우측 보기 전환 고정, 데스크톱(sm+)은 기존 줄바꿈 배치 유지
export default function ListToolbar({ filters, genres, years, onChange, view, onView }) {
    return (
        <div className="flex items-center gap-1 rounded-lg border border-mb-border/80 bg-mb-surface px-1 sm:flex-wrap">
            <div className="mb-scrollbar-none flex min-w-0 flex-1 items-center gap-0.5 overflow-x-auto whitespace-nowrap sm:contents">
                <Select label="정렬" value={filters.sort} options={toOptions(ITEM_SORTS)} onChange={(value) => onChange('sort', value)} />
                <Select label="종류" value={filters.type} options={toOptions(ITEM_TYPES)} onChange={(value) => onChange('type', value)} />
                <Select
                    label="장르"
                    value={filters.genre}
                    options={[{ value: 'all', label: '전체' }, ...genres.map((genre) => ({ value: genre, label: genre }))]}
                    onChange={(value) => onChange('genre', value)}
                    disabled={genres.length === 0}
                />
                <Select
                    label="발매 연도"
                    value={filters.year}
                    display={yearLabel(filters.year)}
                    options={yearOptionsOf(years)}
                    onChange={(value) => onChange('year', value)}
                    disabled={years.length === 0}
                />
            </div>

            <div role="group" aria-label="보기 방식" className="ml-auto flex shrink-0 border-l border-mb-border/70 pl-0.5 sm:border-l-0 sm:pl-0">
                <button
                    type="button"
                    onClick={() => onView('grid')}
                    aria-pressed={view === 'grid'}
                    aria-label="격자로 보기"
                    className={`${VIEW_BUTTON} ${view === 'grid' ? 'text-mb-accent-text' : 'text-mb-text-2 hover:bg-mb-surface-2 hover:text-mb-text'}`}
                >
                    <LayoutGrid className="h-5 w-5" aria-hidden="true" />
                </button>
                <button
                    type="button"
                    onClick={() => onView('rows')}
                    aria-pressed={view === 'rows'}
                    aria-label="목록으로 보기"
                    className={`${VIEW_BUTTON} ${view === 'rows' ? 'text-mb-accent-text' : 'text-mb-text-2 hover:bg-mb-surface-2 hover:text-mb-text'}`}
                >
                    <List className="h-5 w-5" aria-hidden="true" />
                </button>
            </div>
        </div>
    )
}
