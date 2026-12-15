import { useRef, useState } from 'react'
import { LayoutGrid, List, SlidersHorizontal, X } from 'lucide-react'
import { Button, DialogShell, OptionList, Select } from '../ui'
import { ITEM_SORTS, ITEM_TYPES, genreValueOf } from './listItemUtils'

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

const genreOptionsOf = (genres) => [{ value: 'all', label: '전체' }, ...genres]

const FILTER_KEYS = ['type', 'genre', 'year']

const VIEW_BUTTON = 'mb-press flex h-11 w-11 items-center justify-center rounded-lg'

// 좁은 화면의 종류·장르·연도 필터. 고르는 즉시 목록에 반영되고, 시트는 결과 수를 보여 주며 닫힘.
// 네이티브 dialog 최상위 층 아래로 깔리는 Radix 팝오버 대신 시트 안에서 바로 고르는 목록 사용
function FilterSheet({ filters, genres, years, activeCount, resultCount, onChange, onReset, onClose }) {
    const sheetRef = useRef(null)
    const groups = [
        { key: 'type', label: '종류', options: toOptions(ITEM_TYPES) },
        genres.length > 0 && { key: 'genre', label: '장르', options: genreOptionsOf(genres) },
        years.length > 0 && { key: 'year', label: '발매 연도', options: yearOptionsOf(years) },
    ].filter(Boolean)

    return (
        <DialogShell
            ref={sheetRef}
            variant="sheet"
            sizeClass="w-[min(440px,calc(100%-32px))]"
            onClose={onClose}
            aria-labelledby="list-filter-title"
        >
            <div className="flex items-center justify-between pb-1 pl-4 pr-2 pt-1 md:pt-3">
                <h2 id="list-filter-title" className="text-lead font-semibold text-mb-text">필터</h2>
                <button
                    type="button"
                    onClick={() => sheetRef.current?.close()}
                    aria-label="닫기"
                    className="flex h-11 w-11 items-center justify-center rounded-lg text-mb-text-2 hover:bg-mb-surface-2 hover:text-mb-text"
                >
                    <X className="h-5 w-5" aria-hidden="true" />
                </button>
            </div>
            <div className="max-h-[60dvh] divide-y divide-mb-border overflow-y-auto overscroll-contain border-y border-mb-border px-2">
                {groups.map((group) => (
                    <section key={group.key} aria-labelledby={`list-filter-${group.key}`} className="py-2">
                        <h3 id={`list-filter-${group.key}`} className="px-2.5 pb-0.5 pt-1 text-sm font-semibold text-mb-text-2">{group.label}</h3>
                        <OptionList
                            label={group.label}
                            options={group.options}
                            value={filters[group.key]}
                            onChange={(value) => onChange(group.key, value)}
                        />
                    </section>
                ))}
            </div>
            <div className="flex gap-2 p-4">
                <Button variant="secondary" className="flex-1" onClick={onReset} disabled={activeCount === 0}>초기화</Button>
                <Button className="flex-1" onClick={() => sheetRef.current?.close()}>항목 {resultCount}개 보기</Button>
            </div>
        </DialogShell>
    )
}

// 리스트 항목 막대. 상자 없이 바탕 위 한 줄(뮤직보드 'Sort By · Type · Genre' 줄).
// 좁은 화면은 정렬·필터 단추·보기 전환만 한 줄에 두고 나머지 필터는 하단 시트로. 적용 중인 필터 수를 단추에 표시
export default function ListToolbar({ filters, genres, years, resultCount, onChange, onReset, view, onView }) {
    const [sheetOpen, setSheetOpen] = useState(false)
    const activeCount = FILTER_KEYS.filter((key) => filters[key] !== 'all').length
    const genre = genreValueOf(genres, filters.genre)

    return (
        <>
            <div className="-ml-2 -mr-3 flex items-center gap-1">
                <div className="flex min-w-0 flex-1 flex-wrap items-center gap-0.5">
                    <Select label="정렬" value={filters.sort} options={toOptions(ITEM_SORTS)} onChange={(value) => onChange('sort', value)} />
                    <div className="hidden sm:contents">
                        <Select label="종류" value={filters.type} options={toOptions(ITEM_TYPES)} onChange={(value) => onChange('type', value)} />
                        <Select
                            label="장르"
                            value={genre}
                            options={genreOptionsOf(genres)}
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
                    <button
                        type="button"
                        onClick={() => setSheetOpen(true)}
                        aria-haspopup="dialog"
                        aria-label={activeCount > 0 ? `필터 ${activeCount}개 적용 중` : '필터'}
                        className="mb-press inline-flex h-11 shrink-0 items-center gap-1.5 rounded-lg px-2 text-sm hover:bg-mb-surface-2 focus-visible:outline-offset-[-2px] sm:hidden"
                    >
                        <SlidersHorizontal
                            className={`h-4 w-4 ${activeCount > 0 ? 'text-mb-accent-text' : 'text-mb-text-2'}`}
                            aria-hidden="true"
                        />
                        <span className="font-semibold text-mb-text">필터</span>
                        {activeCount > 0 && <span className="font-semibold text-mb-accent-text">{activeCount}</span>}
                    </button>
                </div>

                <div role="group" aria-label="보기 방식" className="flex shrink-0">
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

            {sheetOpen && (
                <FilterSheet
                    filters={{ ...filters, genre }}
                    genres={genres}
                    years={years}
                    activeCount={activeCount}
                    resultCount={resultCount}
                    onChange={onChange}
                    onReset={onReset}
                    onClose={() => setSheetOpen(false)}
                />
            )}
        </>
    )
}
