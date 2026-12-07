import { useRef } from 'react'
import { useSearchParams } from 'react-router-dom'
import FeedItem from '../components/home/FeedItem'
import {
    BrowseLayout,
    Button,
    EmptyState,
    ErrorNotice,
    FilterDisclosure,
    InlineSelect,
    Pagination,
    Skeleton,
} from '../components/ui'
import { useApiData } from '../hooks/useApiData'
import useDocumentTitle from '../hooks/useDocumentTitle'
import { reviewAsFeedItem } from '../utils/reviewFeedItem'
import { useRetainedData } from '../hooks/useRetainedData'
import { YEAR_OPTIONS, genreOptions as toGenreOptions, optionLabel, periodParams, readPeriod } from '../utils/filterOptions'

const PAGE_SIZE = 20

// option은 펼친 목록의 줄, short는 접힌 머리와 좁은 화면 선택 상자에 보이는 현재 값
// 요즘 뜨는순은 쓴 시점과 무관한 최근 반응, 이번 주는 이번 주에 쓴 리뷰라 문구로 차이를 드러냄
const ORDERS = [
    { key: 'trending', option: '요즘 뜨는순 (최근 7일 반응)', short: '요즘 뜨는순', heading: '요즘 뜨는 리뷰' },
    { key: 'popular', option: '인기순 (전체 기간)', short: '인기순', heading: '인기 리뷰' },
    { key: 'week', option: '이번 주에 쓴 리뷰 인기순', short: '이번 주 인기순', heading: '이번 주 인기 리뷰' },
    { key: 'latest', option: '최신순', short: '최신순', heading: '최신 리뷰' },
    { key: 'oldest', option: '오래된순', short: '오래된순', heading: '오래된 리뷰' },
    { key: 'highest', option: '별점 높은순', short: '별점 높은순', heading: '별점 높은 리뷰' },
    { key: 'lowest', option: '별점 낮은순', short: '별점 낮은순', heading: '별점 낮은 리뷰' },
]

const TYPE_OPTIONS = [
    { value: '', label: '전체' },
    { value: 'ALBUM', label: '앨범' },
    { value: 'SONG', label: '곡' },
    { value: 'ARTIST', label: '아티스트' },
]

const ORDER_OPTIONS = ORDERS.map((order) => ({ value: order.key, label: order.option }))

function readFilters(searchParams) {
    const order = searchParams.get('order')
    const type = searchParams.get('type')
    const page = Number(searchParams.get('page'))
    return withoutCatalogFilters({
        order: ORDERS.some((item) => item.key === order) ? order : 'popular',
        type: TYPE_OPTIONS.some((item) => item.value && item.value === type) ? type : '',
        genre: searchParams.get('genre') || '',
        period: readPeriod(searchParams),
        page: Number.isInteger(page) && page > 1 ? page : 1,
    })
}

// 아티스트 리뷰는 장르·발매 연도가 없어 그 조건을 걸면 항상 빈 목록이므로 조건을 비우고 칸도 숨김
const hasCatalogFilters = (filters) => filters.type !== 'ARTIST'
const withoutCatalogFilters = (filters) => (hasCatalogFilters(filters) ? filters : { ...filters, genre: '', period: '' })

// 기본값(인기 · 전체 · 1쪽)은 주소에서 빼서 '/reviews'가 그대로 인기 리뷰
function writeFilters(filters) {
    const params = periodParams(filters.period)
    if (filters.order !== 'popular') params.order = filters.order
    if (filters.type) params.type = filters.type
    if (filters.genre) params.genre = filters.genre
    if (filters.page > 1) params.page = String(filters.page)
    return params
}

// 기본 정렬이어도 order를 보내야 서버가 둘러보기 규칙(본문 있는 리뷰, 화이트리스트 정렬)을 씀
function apiUrl(filters) {
    const params = new URLSearchParams({
        order: filters.order,
        page: String(filters.page - 1),
        size: String(PAGE_SIZE),
        ...periodParams(filters.period),
    })
    if (filters.type) params.set('type', filters.type)
    if (filters.genre) params.set('genre', filters.genre)
    return `/api/reviews?${params}`
}

// lg 이상 오른쪽 열. 모든 조건이 평소엔 접힌 카드라 목록 첫 화면을 가리지 않음
function SideFilters({ filters, genreOptions, onChange }) {
    return (
        <div className="hidden flex-col gap-3 lg:flex">
            <FilterDisclosure
                label="정렬 기준"
                valueLabel={ORDERS.find((item) => item.key === filters.order).short}
                options={ORDER_OPTIONS}
                value={filters.order}
                onChange={(order) => onChange({ order })}
                clearable={false}
            />
            <FilterDisclosure
                label="유형"
                valueLabel={optionLabel(TYPE_OPTIONS, filters.type)}
                options={TYPE_OPTIONS}
                value={filters.type}
                onChange={(type) => onChange({ type })}
            />
            {hasCatalogFilters(filters) && (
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

// lg 미만에서는 목록 위 한 줄. 정렬이 일곱 가지라 칸 나눔 대신 선택 상자
function CompactFilters({ filters, genreOptions, onChange, onReset }) {
    const filtered = Boolean(filters.type || filters.genre || filters.period)
    return (
        // 선택 상자 안쪽 여백만큼 줄 전체를 당겨 줄바꿈된 둘째 줄도 본문 왼쪽 선에 맞춤
        <div className="-ml-2 flex flex-wrap items-center gap-1 lg:hidden">
            <h2 className="sr-only">필터</h2>
            <InlineSelect
                label="정렬"
                value={filters.order}
                display={ORDERS.find((item) => item.key === filters.order).short}
                onChange={(order) => onChange({ order })}
            >
                {ORDERS.map((order) => <option key={order.key} value={order.key}>{order.option}</option>)}
            </InlineSelect>
            <InlineSelect
                label="유형"
                value={filters.type}
                display={optionLabel(TYPE_OPTIONS, filters.type)}
                onChange={(type) => onChange({ type })}
            >
                {TYPE_OPTIONS.map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}
            </InlineSelect>
            {hasCatalogFilters(filters) && (
                <>
                    <InlineSelect
                        label="장르"
                        value={filters.genre}
                        display={optionLabel(genreOptions, filters.genre)}
                        onChange={(genre) => onChange({ genre })}
                    >
                        {genreOptions.map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}
                    </InlineSelect>
                    <InlineSelect
                        label="발매 연도"
                        value={filters.period}
                        display={optionLabel(YEAR_OPTIONS, filters.period)}
                        onChange={(period) => onChange({ period })}
                    >
                        {YEAR_OPTIONS.map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}
                    </InlineSelect>
                </>
            )}
            {filtered && <Button variant="ghost" className="h-11 px-3" onClick={onReset}>필터 초기화</Button>}
        </div>
    )
}

function CardSkeletons() {
    return (
        <div aria-hidden="true" className="space-y-4">
            {Array.from({ length: 3 }, (_, index) => (
                <div key={index} className="rounded-lg bg-mb-surface p-4 sm:p-5">
                    <div className="flex items-center gap-3">
                        <Skeleton width={56} height={56} borderRadius={4} />
                        <div className="flex-1">
                            <Skeleton height={18} width="45%" />
                            <Skeleton height={16} width="30%" />
                        </div>
                    </div>
                    <Skeleton className="mt-4" height={16} count={3} />
                </div>
            ))}
        </div>
    )
}

export default function ReviewsPage() {
    const [searchParams, setSearchParams] = useSearchParams()
    const filters = readFilters(searchParams)
    const reviews = useRetainedData(apiUrl(filters), '리뷰 목록을 불러오지 못했습니다.')
    const genreOptions = toGenreOptions(useApiData('/api/genres/preferred').data)
    const listRef = useRef(null)

    const order = ORDERS.find((item) => item.key === filters.order)
    useDocumentTitle(order.heading)

    const data = reviews.data
    const items = data?.content ?? []
    const totalPages = data?.totalPages ?? 0
    const filtered = Boolean(filters.type || filters.genre || filters.period)
    const firstLoad = !data && !reviews.error
    const enter = reviews.changed ? 'mb-rise' : 'mb-fade-in'

    const scrollToList = () => {
        const top = listRef.current?.getBoundingClientRect().top
        if (top !== undefined && top < 0) window.scrollTo({ top: window.scrollY + top - 96 })
    }

    // 조건을 바꾸면 1쪽부터. 쪽 이동만 기록에 쌓아 뒤로 가기로 앞 쪽에 돌아옴
    const update = (patch) => {
        setSearchParams(writeFilters(withoutCatalogFilters({ ...filters, page: 1, ...patch })), { replace: true })
        scrollToList()
    }
    const changePage = (page) => {
        setSearchParams(writeFilters({ ...filters, page }))
        scrollToList()
    }
    const resetFilters = () => update({ type: '', genre: '', period: '' })

    let emptyCopy
    if (filters.page > 1) {
        emptyCopy = { title: '이 페이지에는 리뷰가 없습니다', actionLabel: '첫 페이지로', onAction: () => changePage(1) }
    } else if (filtered) {
        emptyCopy = { title: '조건에 맞는 리뷰가 없습니다', description: '유형이나 장르, 발매 연도를 넓혀 보세요.', actionLabel: '필터 초기화', onAction: resetFilters }
    } else if (filters.order === 'trending') {
        emptyCopy = { title: '최근 7일 동안 반응을 받은 리뷰가 없습니다', description: '좋아요와 댓글이 모이는 리뷰가 여기에 올라옵니다.', actionLabel: '인기순으로 보기', onAction: () => update({ order: 'popular' }) }
    } else if (filters.order === 'week') {
        emptyCopy = { title: '최근 7일 동안 쓰인 리뷰가 없습니다', description: '전체 기간 인기 리뷰는 계속 볼 수 있습니다.', actionLabel: '인기 리뷰 보기', onAction: () => update({ order: 'popular' }) }
    } else {
        emptyCopy = { title: '아직 리뷰가 없습니다', description: '곡을 찾아 첫 리뷰를 남겨 보세요.', actionLabel: '곡 찾기', actionTo: '/songs' }
    }

    return (
        <BrowseLayout
            title={order.heading}
            side={(
                <>
                    <SideFilters filters={filters} genreOptions={genreOptions} onChange={update} />
                    <CompactFilters filters={filters} genreOptions={genreOptions} onChange={update} onReset={resetFilters} />
                </>
            )}
            sideLabel="리뷰 조건"
            mainRef={listRef}
        >
            {reviews.error && (
                <div className="flex flex-wrap items-center gap-2">
                    <ErrorNotice>리뷰 목록을 불러오지 못했습니다.</ErrorNotice>
                    <Button variant="ghost" className="h-11 px-3" onClick={reviews.retry}>다시 시도</Button>
                    {filtered && <Button variant="ghost" className="h-11 px-3" onClick={resetFilters}>필터 초기화</Button>}
                </div>
            )}

            {firstLoad && <CardSkeletons />}

            {data && !reviews.error && items.length === 0 && (
                <EmptyState className={`mb-results ${reviews.busy ? '' : enter}`} {...emptyCopy} />
            )}

            {data && !reviews.error && items.length > 0 && (
                <div className="mb-results" aria-busy={reviews.busy}>
                    <ul key={reviews.url} className={`space-y-4 ${enter}`}>
                        {items.map((review) => <li key={review.id}><FeedItem item={reviewAsFeedItem(review)} /></li>)}
                    </ul>
                    <div className="mt-8">
                        <Pagination page={filters.page} totalPages={totalPages} onChange={changePage} label="리뷰 페이지" />
                    </div>
                </div>
            )}
        </BrowseLayout>
    )
}
