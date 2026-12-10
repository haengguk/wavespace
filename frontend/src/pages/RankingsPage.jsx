import { useRef, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { CircleHelp } from 'lucide-react'
import {
    ArtistLink,
    BrowseLayout,
    Button,
    Card,
    EmptyState,
    ErrorNotice,
    FilterDisclosure,
    SegmentedControl,
    Select,
    Skeleton,
    SubjectArt,
} from '../components/ui'
import StarIcon from '../components/ui/StarIcon'
import { useApiData } from '../hooks/useApiData'
import useDocumentTitle from '../hooks/useDocumentTitle'
import { useRetainedData } from '../hooks/useRetainedData'
import { YEAR_OPTIONS, genreOptions as toGenreOptions, optionLabel, periodParams, readPeriod } from '../utils/filterOptions'
import { formatAverage } from '../utils/rating'
import { artistSubjectPath } from '../utils/reviewSubject'

// 서버 상한(100위)까지 한 번에 받음. 조건별 10분 캐시라 페이지를 나눠 부를 이유가 없음
const RANK_LIMIT = 100
const TOP_RANKS = 3

// subject: 주격 조사를 붙인 형태("앨범이", "아티스트가"). catalog: 발매 연도·장르 조건이 있는 대상
const TYPES = [
    { key: 'ALBUM', label: '앨범', noun: '앨범', subject: '앨범이', catalog: true },
    { key: 'SONG', label: '곡', noun: '곡', subject: '곡이', catalog: true },
    { key: 'ARTIST', label: '아티스트', noun: '아티스트', subject: '아티스트가', catalog: false },
]
const hasCatalogFilters = (type) => TYPES.find((item) => item.key === type)?.catalog ?? true

const SORTS = [
    { key: 'rating', label: '평점', option: '평점 높은순', heading: (noun) => `평점 높은 ${noun}` },
    { key: 'popular', label: '평가 수', option: '평가 많은순', heading: (noun) => `많이 평가된 ${noun}` },
    { key: 'week', label: '이번 주', option: '이번 주 인기순', heading: (noun) => `이번 주 인기 ${noun}` },
]

const SORT_OPTIONS = SORTS.map((item) => ({ value: item.key, label: item.option }))

const HELP = {
    rating: (minRatings, noun) => `평가 ${minRatings}개 이상인 ${noun}만 보입니다. 평가가 적으면 전체 평균 쪽으로 보정한 점수로 정렬합니다.`,
    popular: () => '지금까지 받은 평가가 많은 순서입니다. 수가 같으면 평균이 높은 쪽이 위에 옵니다.',
    week: () => '최근 7일 동안 받은 평가가 많은 순서입니다. 평균과 평가 수도 이 기간의 값입니다.',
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

// lg 이상 오른쪽 열. 모든 조건이 평소엔 접힌 카드. 정렬은 늘 값이 있어 지우기 없음. 대상은 목록 위 탭
function SideFilters({ filters, genreOptions, onChange }) {
    return (
        <div className="hidden flex-col gap-3 lg:flex">
            <FilterDisclosure
                label="정렬 기준"
                valueLabel={optionLabel(SORT_OPTIONS, filters.sort)}
                options={SORT_OPTIONS}
                value={filters.sort}
                onChange={(sort) => onChange({ sort })}
                clearable={false}
                defaultOpen
            />
            {hasCatalogFilters(filters.type) && (
                <>
                    <FilterDisclosure
                        label="장르"
                        valueLabel={optionLabel(genreOptions, filters.genre)}
                        options={genreOptions}
                        value={filters.genre}
                        onChange={(genre) => onChange({ genre })}
                    />
                    <FilterDisclosure
                        label="발매 연도"
                        valueLabel={optionLabel(YEAR_OPTIONS, filters.period)}
                        options={YEAR_OPTIONS}
                        value={filters.period}
                        onChange={(period) => onChange({ period })}
                    />
                </>
            )}
        </div>
    )
}

// lg 미만에는 정렬·대상 세그먼트가 위아래로 놓여 보이는 이름으로 구분. 낭독은 세그먼트 자체 이름이 맡아 겹치지 않게 숨김
function SegmentLabel({ children }) {
    return <span aria-hidden="true" className="shrink-0 text-sm font-semibold text-mb-text-2 lg:hidden">{children}</span>
}

// lg 미만에서는 목록 위 한 줄. 펼침 카드를 쌓으면 순위가 화면 아래로 밀림
function CompactFilters({ filters, genreOptions, onChange, onReset }) {
    const filtered = Boolean(filters.period || filters.genre)
    return (
        <div className="lg:hidden">
            <h2 className="sr-only">필터</h2>
            <div className="flex items-center gap-3">
                <SegmentLabel>정렬</SegmentLabel>
                <SegmentedControl
                    label="정렬"
                    items={SORTS}
                    value={filters.sort}
                    onChange={(sort) => onChange({ sort })}
                    className="min-w-0 flex-1 sm:flex-none"
                />
            </div>
            {/* 선택 상자 안쪽 여백만큼 줄 전체를 당겨 줄바꿈된 둘째 줄도 본문 왼쪽 선에 맞춤. 아티스트는 걸 조건이 없어 줄 생략 */}
            {hasCatalogFilters(filters.type) && (
                <div className="-ml-2 mt-2 flex items-center gap-1 overflow-x-auto mb-scrollbar-none">
                    <Select
                        label="발매 연도"
                        value={filters.period}
                        display={optionLabel(YEAR_OPTIONS, filters.period)}
                        options={YEAR_OPTIONS}
                        onChange={(period) => onChange({ period })}
                    />
                    <Select
                        label="장르"
                        value={filters.genre}
                        display={optionLabel(genreOptions, filters.genre)}
                        options={genreOptions}
                        onChange={(genre) => onChange({ genre })}
                    />
                    {filtered && <Button variant="ghost" className="h-11 shrink-0 whitespace-nowrap px-3" onClick={onReset}>필터 초기화</Button>}
                </div>
            )}
        </div>
    )
}

const ROW_PATHS = {
    ALBUM: (item) => `/albums/${item.itunesId}`,
    SONG: (item) => `/songs/${item.itunesId}`,
    ARTIST: (item) => artistSubjectPath(item.title, item.itunesId),
}

// 아티스트는 커버 대신 위키미디어 사진(없으면 기본 모노그램 원)과 이름만. 1~3위는 커버·순위 숫자로 에디토리얼 위계 강조
function RankingRow({ item }) {
    const isArtist = item.type === 'ARTIST'
    const to = (ROW_PATHS[item.type] ?? ROW_PATHS.SONG)(item)
    const top = item.rank <= TOP_RANKS
    return (
        // 제목 링크가 행 전체를 덮고 아티스트 링크만 그 위로 올림
        <li className={`relative flex items-center gap-3 px-3 hover:bg-mb-surface-2 sm:gap-4 sm:px-4 ${top ? 'min-h-[5.5rem] py-3.5' : 'min-h-[4.5rem] py-2.5'}`}>
            <span
                className={`flex shrink-0 items-center justify-center tabular-nums ${top ? 'w-9 text-headline-sm font-bold text-mb-accent-text' : 'w-9 text-body font-semibold text-mb-text-2'}`}
            >
                {item.rank}
                <span className="sr-only">위</span>
            </span>
            <SubjectArt
                shape={isArtist ? 'round' : 'square'}
                name={item.title}
                src={item.imageUrl?.replace('100x100', '200x200')}
                photo={item.artistImage}
                size={top ? 64 : 52}
            />
            <span className="min-w-0 flex-1">
                <Link
                    to={to}
                    className={`block truncate rounded font-semibold text-mb-text after:absolute after:inset-0 after:content-[''] focus-visible:outline-none focus-visible:after:outline focus-visible:after:outline-2 focus-visible:after:outline-offset-[-2px] focus-visible:after:outline-mb-accent ${top ? 'text-lead' : ''}`}
                >
                    {item.title}
                </Link>
                {!isArtist && (
                    <span className="block truncate text-sm text-mb-text-2">
                        <ArtistLink name={item.artist} />{item.releaseYear ? ` · ${item.releaseYear}` : ''}
                    </span>
                )}
            </span>
            <span className="shrink-0 text-right">
                <span className="flex items-center justify-end gap-1 font-semibold tabular-nums text-mb-text">
                    <StarIcon fill={1} className="h-4 w-4" />
                    <span className="sr-only">평균</span>
                    {formatAverage(item.averageRating)}
                </span>
                <span className="block text-sm tabular-nums text-mb-text-2">평가 {item.ratingCount.toLocaleString()}</span>
            </span>
        </li>
    )
}

function RowSkeletons() {
    return (
        <Card padded={false} aria-hidden="true" className="divide-y divide-mb-border">
            {Array.from({ length: 8 }, (_, index) => (
                <div key={index} className="flex items-center gap-4 px-4 py-2.5">
                    <Skeleton circle width={32} height={32} />
                    <Skeleton width={52} height={52} borderRadius={4} />
                    <div className="flex-1">
                        <Skeleton height={18} width="55%" />
                        <Skeleton height={16} width="35%" />
                    </div>
                </div>
            ))}
        </Card>
    )
}

export default function RankingsPage() {
    const [searchParams, setSearchParams] = useSearchParams()
    const filters = readFilters(searchParams)
    const rankings = useRetainedData(apiUrl(filters), '순위를 불러오지 못했습니다.')
    const genreOptions = toGenreOptions(useApiData('/api/genres/preferred').data)
    const [showCriteria, setShowCriteria] = useState(false)
    const listRef = useRef(null)

    const type = TYPES.find((item) => item.key === filters.type)
    const sort = SORTS.find((item) => item.key === filters.sort)
    const heading = sort.heading(type.noun)
    useDocumentTitle(heading)

    const data = rankings.data
    const minRatings = data?.minRatings ?? 2
    const items = data?.items ?? []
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
                description: '전체 기간 순위는 평가 수 정렬에서 볼 수 있습니다.',
                actionLabel: '평가 수 순으로 보기',
                onAction: () => update({ sort: 'popular' }),
            },
        }[filters.sort]

    return (
        <BrowseLayout
            title={heading}
            side={(
                <>
                    <SideFilters filters={filters} genreOptions={genreOptions} onChange={update} />
                    <CompactFilters filters={filters} genreOptions={genreOptions} onChange={update} onReset={resetFilters} />
                </>
            )}
            sideLabel="순위 조건"
            stickySide
            mainRef={listRef}
        >
            {/* 메뉴는 정렬만 고르고 들어오므로 대상은 목록 바로 위에서 전환. 옆에 정렬 기준 안내 토글 배치 */}
            <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
                <div className="flex w-full items-center gap-3 sm:w-auto">
                    <SegmentLabel>대상</SegmentLabel>
                    <SegmentedControl
                        label="순위 대상"
                        items={TYPES}
                        value={filters.type}
                        onChange={(next) => update({ type: next })}
                        className="min-w-0 flex-1 sm:flex-none"
                    />
                </div>
                <button
                    type="button"
                    aria-expanded={showCriteria}
                    aria-controls="rankings-criteria"
                    onClick={() => setShowCriteria((open) => !open)}
                    className="inline-flex h-11 items-center gap-1.5 rounded-lg px-2 text-sm font-medium text-mb-text-2 hover:bg-mb-surface-2 hover:text-mb-text"
                >
                    <CircleHelp className="h-4 w-4" aria-hidden="true" />
                    정렬 기준 안내
                </button>
            </div>
            {showCriteria && (
                <p id="rankings-criteria" className="mb-4 rounded-lg border border-mb-border/80 bg-mb-surface px-4 py-3 text-sm leading-relaxed text-mb-text-2">
                    {HELP[filters.sort](minRatings, type.noun)}
                    {` 순위는 최대 ${RANK_LIMIT}위까지 집계합니다.`}
                </p>
            )}

            {rankings.error && (
                <div className="flex flex-wrap items-center gap-2">
                    <ErrorNotice>순위를 불러오지 못했습니다.</ErrorNotice>
                    <Button variant="ghost" className="h-11 px-3" onClick={rankings.retry}>다시 시도</Button>
                    {filtered && <Button variant="ghost" className="h-11 px-3" onClick={resetFilters}>필터 초기화</Button>}
                </div>
            )}

            {firstLoad && <RowSkeletons />}

            {data && !rankings.error && items.length === 0 && (
                <EmptyState className={`mb-results ${rankings.busy ? '' : enter}`} {...emptyCopy} />
            )}

            {data && !rankings.error && items.length > 0 && (
                <div className="mb-results" aria-busy={rankings.busy}>
                    <Card padded={false} key={rankings.url} className={`overflow-hidden ${enter}`}>
                        <ol className="divide-y divide-mb-border">
                            {items.map((item) => <RankingRow key={`${item.type}-${item.itunesId}`} item={item} />)}
                        </ol>
                    </Card>
                </div>
            )}
        </BrowseLayout>
    )
}
