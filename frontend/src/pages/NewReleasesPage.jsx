import { useRef } from 'react'
import { useSearchParams } from 'react-router-dom'
import {
    BrowseLayout,
    Button,
    CoverCard,
    EmptyState,
    ErrorNotice,
    FilterBar,
    Pagination,
    SegmentedControl,
    Select,
    Skeleton,
} from '../components/ui'
import { useApiData } from '../hooks/useApiData'
import useDocumentTitle from '../hooks/useDocumentTitle'
import { useRetainedData } from '../hooks/useRetainedData'
import { genreOptions as toGenreOptions } from '../utils/filterOptions'
import { artistSubjectPath } from '../utils/reviewSubject'
import { formatReleaseDay, recordTypeLabel, releaseTitle, weekLabel, weeksBefore } from '../utils/release'

const PAGE_SIZE = 24
const GRID = 'grid grid-cols-2 gap-x-4 gap-y-8 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6'

const SORTS = [
    { key: 'hot', label: '화제순' },
    { key: 'latest', label: '최신순' },
]
const TYPES = [
    { key: 'album', label: '앨범·EP' },
    { key: 'all', label: '싱글 포함' },
]
const TYPE_OPTIONS = TYPES.map((item) => ({ value: item.key, label: item.label }))

const HELP = {
    hot: '발매 뒤 Wavespace에 남은 평가가 많은 순서입니다. 평가 수가 같으면 오늘 Apple Music 한국 앨범 차트 순위가 높은 쪽이 먼저 옵니다.',
    latest: '발매일이 최근인 순서입니다. 같은 날 나온 앨범은 Apple Music 한국 앨범 차트에 든 쪽이 먼저 옵니다.',
}

function readFilters(searchParams) {
    const sort = searchParams.get('sort')
    const type = searchParams.get('type')
    const page = Number(searchParams.get('page'))
    return {
        sort: SORTS.some((item) => item.key === sort) ? sort : 'hot',
        type: TYPES.some((item) => item.key === type) ? type : 'album',
        genre: searchParams.get('genre') || '',
        page: Number.isInteger(page) && page > 1 ? page : 1,
    }
}

// 기본값은 주소에서 빼서 '/new-releases'가 화제순 앨범·EP 그대로 남음
function writeFilters(filters) {
    const params = {}
    if (filters.sort !== 'hot') params.sort = filters.sort
    if (filters.type !== 'album') params.type = filters.type
    if (filters.genre) params.genre = filters.genre
    if (filters.page > 1) params.page = String(filters.page)
    return params
}

function apiUrl(filters) {
    const params = new URLSearchParams({
        sort: filters.sort,
        type: filters.type,
        page: String(filters.page - 1),
        size: String(PAGE_SIZE),
    })
    if (filters.genre) params.set('genre', filters.genre)
    return `/api/albums/new-releases?${params}`
}

// 커버 아래 셋째 줄. 대부분이 정규 앨범이라 형태는 EP·싱글일 때만, KR 차트 밖이면 순위 없이
function releaseMeta(item) {
    return [
        formatReleaseDay(item.releaseDate),
        item.recordType === 'ALBUM' ? null : recordTypeLabel(item.recordType),
        item.chartRank ? `차트 ${item.chartRank}위` : null,
    ].filter(Boolean)
}

// 좁은 칸에서는 항목 사이에서만 줄바꿈. 구분점은 항목 앞 칸에 두고 줄 전체를 그 폭만큼 왼쪽으로 당겨
// 각 줄 머리에 온 구분점은 잘려 보이지 않음(줄 끝에 '·'가 남지 않게)
function ReleaseMeta({ item }) {
    return (
        <p className="mt-1 overflow-hidden text-sm text-mb-text-2">
            <span className="-ml-4 flex flex-wrap">
                {releaseMeta(item).map((part) => (
                    <span key={part} className="whitespace-nowrap before:inline-block before:w-4 before:text-center before:content-['·']">
                        {part}
                    </span>
                ))}
            </span>
        </p>
    )
}

function ReleaseCard({ item }) {
    return (
        <li className="min-w-0">
            <CoverCard
                to={`/albums/${item.itunesCollectionId}`}
                cover={item.imageUrl?.replace('100x100', '300x300')}
                title={releaseTitle(item.title)}
                artist={item.artist}
                artistTo={artistSubjectPath(item.artist)}
                footer={<ReleaseMeta item={item} />}
            />
        </li>
    )
}

// 최신순은 달력 주마다 끊어 날짜를 하나씩 읽지 않아도 되게 함. 화제순은 묶지 않음
function weekGroups(items, today) {
    const groups = []
    for (const item of items) {
        const weeks = weeksBefore(item.releaseDate, today) ?? 0
        const last = groups[groups.length - 1]
        if (last && last.weeks === weeks) last.items.push(item)
        else groups.push({ weeks, items: [item] })
    }
    return groups
}

function ReleaseGrid({ items, sort, today }) {
    if (sort !== 'latest') {
        return <ul className={GRID}>{items.map((item) => <ReleaseCard key={item.itunesCollectionId} item={item} />)}</ul>
    }
    return (
        <div className="space-y-10">
            {weekGroups(items, today).map((group) => (
                <section key={group.weeks} aria-label={weekLabel(group.weeks)}>
                    <h2 className="mb-4 text-lg font-semibold text-mb-text">{weekLabel(group.weeks)}</h2>
                    <ul className={GRID}>{group.items.map((item) => <ReleaseCard key={item.itunesCollectionId} item={item} />)}</ul>
                </section>
            ))}
        </div>
    )
}

function GridSkeletons() {
    return (
        <div className={GRID} aria-hidden="true">
            {Array.from({ length: 12 }, (_, index) => (
                <div key={index}>
                    <Skeleton className="aspect-square" height="auto" borderRadius={4} style={{ aspectRatio: '1 / 1' }} />
                    <Skeleton height={18} width="80%" className="mt-2" />
                    <Skeleton height={16} width="55%" />
                    <Skeleton height={16} width="45%" />
                </div>
            ))}
        </div>
    )
}

export default function NewReleasesPage() {
    const [searchParams, setSearchParams] = useSearchParams()
    const filters = readFilters(searchParams)
    const releases = useRetainedData(apiUrl(filters), '신보 목록을 불러오지 못했습니다.')
    const genreOptions = toGenreOptions(useApiData('/api/genres/preferred').data)
    const mainRef = useRef(null)
    useDocumentTitle('새로 나온 앨범')

    const data = releases.data
    const items = data?.items ?? []
    const firstLoad = !data && !releases.error
    const enter = releases.changed ? 'mb-rise' : 'mb-fade-in'

    // 긴 격자 아래에서 조건·페이지를 바꾸면 새 첫 줄부터 보이도록 목록 머리로
    const scrollToList = () => {
        const top = mainRef.current?.getBoundingClientRect().top
        if (top !== undefined && top < 0) window.scrollTo({ top: window.scrollY + top - 96 })
    }
    const update = (patch) => {
        setSearchParams(writeFilters({ ...filters, page: 1, ...patch }), { replace: true })
        scrollToList()
    }
    const changePage = (page) => {
        setSearchParams(writeFilters({ ...filters, page }))
        scrollToList()
    }

    const emptyCopy = filters.genre
        ? {
            title: '조건에 맞는 앨범이 없습니다',
            description: '최근 4주 안에 이 장르로 나온 앨범이 없습니다.',
            actionLabel: '장르 조건 지우기',
            onAction: () => update({ genre: '' }),
        }
        : filters.type === 'album'
            ? {
                title: '최근 4주 안에 나온 앨범이 없습니다',
                description: '싱글까지 넓히면 더 많은 신곡을 볼 수 있습니다.',
                actionLabel: '싱글 포함으로 보기',
                onAction: () => update({ type: 'all' }),
            }
            : {
                title: '최근 4주 안에 나온 음악이 없습니다',
                description: '새 발매는 매일 새벽에 모읍니다.',
                actionLabel: '음악 찾기',
                actionTo: '/songs',
            }

    return (
        <BrowseLayout
            title="새로 나온 앨범"
            description="최근 4주 · Apple Music 발매일 기준"
            filterLabel="신보 조건"
            filters={(
                <FilterBar onReset={filters.genre ? () => update({ genre: '' }) : null}>
                    <SegmentedControl label="정렬" items={SORTS} value={filters.sort} onChange={(sort) => update({ sort })} className="shrink-0" />
                    <Select variant="value" label="종류" value={filters.type} options={TYPE_OPTIONS} onChange={(type) => update({ type })} />
                    <Select variant="filter" label="장르" value={filters.genre} options={genreOptions} onChange={(genre) => update({ genre })} />
                </FilterBar>
            )}
            mainRef={mainRef}
        >
            {releases.error && (
                <div className="flex flex-wrap items-center gap-2">
                    <ErrorNotice>신보 목록을 불러오지 못했습니다.</ErrorNotice>
                    <Button variant="ghost" className="h-11 px-3" onClick={releases.retry}>다시 시도</Button>
                </div>
            )}

            {firstLoad && <GridSkeletons />}

            {data && !releases.error && items.length === 0 && (
                <EmptyState className={`mb-results ${releases.busy ? '' : enter}`} {...emptyCopy} />
            )}

            {data && !releases.error && items.length > 0 && (
                <div className="mb-results" aria-busy={releases.busy}>
                    <div key={releases.url} className={enter}>
                        <ReleaseGrid items={items} sort={filters.sort} today={data.to} />
                    </div>
                    <div className="mt-10 flex justify-center">
                        <Pagination page={filters.page} totalPages={data.totalPages} onChange={changePage} label="신보 목록 페이지" />
                    </div>
                    <p className="mt-6 max-w-[68ch] text-sm text-mb-text-2">{HELP[filters.sort]}</p>
                </div>
            )}
        </BrowseLayout>
    )
}
