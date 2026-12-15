import { useRef } from 'react'
import { useSearchParams } from 'react-router-dom'
import RankingList, { RankingListSkeleton } from '../components/ranking/RankingList'
import {
    BrowseLayout,
    Button,
    EmptyState,
    ErrorNotice,
    FilterBar,
    SegmentedControl,
    Select,
} from '../components/ui'
import { useApiData } from '../hooks/useApiData'
import useDocumentTitle from '../hooks/useDocumentTitle'
import { useRetainedData } from '../hooks/useRetainedData'
import { DECADE_OPTIONS, genreOptions as toGenreOptions, periodLabel, periodParams, readPeriod } from '../utils/filterOptions'

// 서버 상한(100위)까지 한 번에 받음. 조건별 10분 캐시라 페이지를 나눠 부를 이유가 없음
const RANK_LIMIT = 100
const NO_ITEMS = []

// subject: 주격 조사를 붙인 형태("앨범이", "아티스트가"). catalog: 발매 연도·장르 조건이 있는 대상
const TYPES = [
    { key: 'ALBUM', label: '앨범', noun: '앨범', subject: '앨범이', catalog: true },
    { key: 'SONG', label: '곡', noun: '곡', subject: '곡이', catalog: true },
    { key: 'ARTIST', label: '아티스트', noun: '아티스트', subject: '아티스트가', catalog: false },
]
const hasCatalogFilters = (type) => TYPES.find((item) => item.key === type)?.catalog ?? true

const SORTS = [
    { key: 'rating', label: '평점 높은 순', heading: (noun) => `평점 높은 ${noun}` },
    { key: 'popular', label: '평가 많은 순', heading: (noun) => `많이 평가된 ${noun}` },
    { key: 'week', label: '이번 주 인기순', heading: (noun) => `이번 주 인기 ${noun}` },
]

const SORT_OPTIONS = SORTS.map((item) => ({ value: item.key, label: item.label }))

// 목록 아래 정렬 기준 한 줄. 결과가 적을 때 순위가 비어 보이는 이유를 같은 자리에서 설명(새로 나온 앨범과 같은 자리)
const HELP = {
    rating: (noun, minRatings) => `평가가 ${minRatings}개 이상인 ${noun}만 오릅니다. 평가가 적을수록 전체 평균 쪽으로 보정한 평점으로 줄을 세워, 한두 명의 별점으로 순위가 크게 바뀌지 않습니다.`,
    popular: () => '전체 기간 동안 남은 평가가 많은 순서입니다.',
    week: () => '최근 7일 동안 들어온 평가가 많은 순서입니다.',
}

// 아티스트에는 발매 연도·장르가 없어 서버도 무시하므로 조건을 비우고 칸도 숨김
const withoutCatalogFilters = (filters) => (hasCatalogFilters(filters.type) ? filters : { ...filters, period: '', genre: '' })

function readFilters(searchParams) {
    const type = searchParams.get('type')
    const sort = searchParams.get('sort')
    return withoutCatalogFilters({
        type: TYPES.some((item) => item.key === type) ? type : 'ALBUM',
        sort: SORTS.some((item) => item.key === sort) ? sort : 'rating',
        period: readPeriod(searchParams),
        genre: searchParams.get('genre') || '',
    })
}

// 기본값은 주소에서 빼서 '/rankings'가 평점 높은 앨범 그대로 남음
function writeFilters(filters) {
    const params = periodParams(filters.period)
    if (filters.type !== 'ALBUM') params.type = filters.type
    if (filters.sort !== 'rating') params.sort = filters.sort
    if (filters.genre) params.genre = filters.genre
    return params
}

function apiUrl(filters) {
    const params = new URLSearchParams({ type: filters.type, sort: filters.sort, size: String(RANK_LIMIT), ...periodParams(filters.period) })
    if (filters.genre) params.set('genre', filters.genre)
    return `/api/rankings?${params}`
}

export default function RankingsPage() {
    const [searchParams, setSearchParams] = useSearchParams()
    const filters = readFilters(searchParams)
    const rankings = useRetainedData(apiUrl(filters), '순위를 불러오지 못했습니다.')
    const genreOptions = toGenreOptions(useApiData('/api/genres/preferred').data)
    const listRef = useRef(null)

    const type = TYPES.find((item) => item.key === filters.type)
    const sort = SORTS.find((item) => item.key === filters.sort)
    const heading = sort.heading(type.noun)
    useDocumentTitle(heading)

    const data = rankings.data
    const minRatings = data?.minRatings ?? 2
    const items = data?.items ?? NO_ITEMS
    const filtered = Boolean(filters.period || filters.genre)
    const firstLoad = !data && !rankings.error
    const enter = rankings.changed ? 'mb-rise' : 'mb-fade-in'

    const update = (patch) => {
        setSearchParams(writeFilters(withoutCatalogFilters({ ...filters, ...patch })), { replace: true })
        // 긴 목록 아래에서 조건을 바꾸면 새 1위부터 보이도록 목록 머리로
        const top = listRef.current?.getBoundingClientRect().top
        if (top !== undefined && top < 0) window.scrollTo({ top: window.scrollY + top - 96 })
    }
    const resetFilters = () => update({ period: '', genre: '' })

    const emptyCopy = filtered
        ? {
            title: '조건에 맞는 순위가 없습니다',
            description: '발매 연도나 장르를 넓혀 보세요.',
            actionLabel: '필터 초기화',
            onAction: resetFilters,
        }
        : {
            rating: {
                title: '아직 순위를 매길 만큼 평가가 모이지 않았습니다',
                description: `평가가 ${minRatings}개 이상 모인 ${type.noun}부터 순위에 오릅니다.`,
                actionLabel: '음악 찾기',
                actionTo: '/songs',
            },
            popular: {
                title: `아직 평가된 ${type.subject} 없습니다`,
                description: '곡을 찾아 첫 평가를 남겨 보세요.',
                actionLabel: '음악 찾기',
                actionTo: '/songs',
            },
            week: {
                title: '최근 7일 동안 들어온 평가가 없습니다',
                description: '전체 기간 순위는 평가 많은 순에서 볼 수 있습니다.',
                actionLabel: '평가 많은 순으로 보기',
                onAction: () => update({ sort: 'popular' }),
            },
        }[filters.sort]

    return (
        <BrowseLayout
            title={heading}
            filterLabel="순위 조건"
            filters={(
                // 메뉴는 정렬만 고르고 들어오므로 대상 전환을 맨 앞에. 좁은 화면은 대상이 한 줄을 다 쓰고 나머지 조건은 그 아래 줄
                <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:gap-2">
                    <SegmentedControl label="순위 대상" items={TYPES} value={filters.type} onChange={(next) => update({ type: next })} className="sm:shrink-0" />
                    <FilterBar className="sm:flex-1" onReset={filtered ? resetFilters : null}>
                        <Select variant="sort" label="정렬" value={filters.sort} options={SORT_OPTIONS} onChange={(next) => update({ sort: next })} />
                        {hasCatalogFilters(filters.type) && (
                            <>
                                <Select variant="filter" label="장르" value={filters.genre} options={genreOptions} onChange={(genre) => update({ genre })} />
                                <Select variant="filter" label="발매 연도" value={filters.period} display={periodLabel(filters.period)} options={DECADE_OPTIONS} onChange={(period) => update({ period })} />
                            </>
                        )}
                    </FilterBar>
                </div>
            )}
            mainRef={listRef}
        >
            {rankings.error && (
                <div className="flex flex-wrap items-center gap-2">
                    <ErrorNotice>순위를 불러오지 못했습니다.</ErrorNotice>
                    <Button variant="ghost" className="h-11 px-3" onClick={rankings.retry}>다시 시도</Button>
                    {filtered && <Button variant="ghost" className="h-11 px-3" onClick={resetFilters}>필터 초기화</Button>}
                </div>
            )}

            {firstLoad && <RankingListSkeleton />}

            {data && !rankings.error && items.length === 0 && (
                <EmptyState className={`mb-results ${rankings.busy ? '' : enter}`} {...emptyCopy} />
            )}

            {data && !rankings.error && items.length > 0 && (
                <div className="mb-results" aria-busy={rankings.busy}>
                    <RankingList key={rankings.url} items={items} className={enter} />
                    <p className="mt-6 max-w-[68ch] text-sm text-mb-text-2">{HELP[filters.sort]?.(type.noun, minRatings)}</p>
                </div>
            )}
        </BrowseLayout>
    )
}
