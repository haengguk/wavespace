import { useEffect, useRef, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import FeedItem from '../components/home/FeedItem'
import FeedList from '../components/home/FeedList'
import FoldedReviews from '../components/home/FoldedReviews'
import PopularSongs from '../components/home/PopularSongs'
import FeaturedReview, { FeaturedReviewSkeleton } from '../components/review/FeaturedReview'
import ReviewLine, { ReviewLineSkeleton } from '../components/review/ReviewLine'
import ReviewsAside from '../components/review/ReviewsAside'
import WriteReviewButton from '../components/review/WriteReviewButton'
import {
    Button,
    EmptyState,
    ErrorNotice,
    FilterBar,
    Pagination,
    Select,
} from '../components/ui'
import { useApiData } from '../hooks/useApiData'
import useDocumentTitle from '../hooks/useDocumentTitle'
import useFeaturedReview from '../hooks/useFeaturedReview'
import useFeaturedSongs from '../hooks/useFeaturedSongs'
import useMediaQuery from '../hooks/useMediaQuery'
import { withoutFeatured } from '../utils/foldedReviews'
import { reviewAsFeedItem } from '../utils/reviewFeedItem'
import { useRetainedData } from '../hooks/useRetainedData'
import { DECADE_OPTIONS, genreOptions as toGenreOptions, periodLabel, periodParams, readPeriod } from '../utils/filterOptions'
import { REVIEW_SAVED_EVENT } from '../utils/reviewEvents'

const PAGE_SIZE = 20
const DEFAULT_ORDER = 'latest'
const POPULAR_SONG_COUNT = 6
// 오른쪽 칸이 서는 폭(grid lg 열과 같은 기준). 좁은 화면은 하단 메뉴의 '평가'가 같은 창을 엶
const WITH_ASIDE_QUERY = '(min-width: 1024px)'

// option은 펼친 목록의 줄, short는 닫힌 선택 상자에 보이는 현재 값
const ORDERS = [
    { key: 'latest', option: '최신순', short: '최신순', heading: '최신 리뷰' },
    { key: 'trending', option: '요즘 뜨는 순 (최근 7일 반응)', short: '요즘 뜨는 순', heading: '요즘 뜨는 리뷰' },
    { key: 'popular', option: '인기순 (전체 기간)', short: '인기순', heading: '인기 리뷰' },
    { key: 'highest', option: '별점 높은 순', short: '별점 높은 순', heading: '별점 높은 리뷰' },
    { key: 'lowest', option: '별점 낮은 순', short: '별점 낮은 순', heading: '별점 낮은 리뷰' },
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
        order: ORDERS.some((item) => item.key === order) ? order : DEFAULT_ORDER,
        type: TYPE_OPTIONS.some((item) => item.value && item.value === type) ? type : '',
        genre: searchParams.get('genre') || '',
        period: readPeriod(searchParams),
        page: Number.isInteger(page) && page > 1 ? page : 1,
    })
}

// 아티스트 리뷰는 장르·발매 연도가 없어 그 조건을 걸면 항상 빈 목록이므로 조건을 비우고 칸도 숨김
const hasCatalogFilters = (filters) => filters.type !== 'ARTIST'
const withoutCatalogFilters = (filters) => (hasCatalogFilters(filters) ? filters : { ...filters, genre: '', period: '' })

// 기본값(최신 · 전체 · 1쪽)은 주소에서 빼서 '/reviews'가 그대로 최신 리뷰
function writeFilters(filters) {
    const params = periodParams(filters.period)
    if (filters.order !== DEFAULT_ORDER) params.order = filters.order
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

// 리뷰가 하나도 없을 때. 빈 안내만 두지 않고 바로 쓸 거리(추천 곡 또는 인기 곡)를 함께 보임
function NoReviews({ popular }) {
    return (
        <>
            <div className="mb-tile flex flex-col items-start gap-4 px-5 py-6 sm:flex-row sm:items-center sm:justify-between sm:gap-6 sm:px-7">
                <div className="min-w-0">
                    <p className="text-section font-bold tracking-[-0.02em] text-mb-text">첫 리뷰를 기다리고 있습니다</p>
                    <p className="mt-1 text-body text-mb-text-2">방금 들은 곡에 별점과 한 문장이면 됩니다.</p>
                </div>
                <WriteReviewButton className="shrink-0" />
            </div>
            <PopularSongs popular={popular} className="mt-10 md:mt-12" />
        </>
    )
}

export default function ReviewsPage() {
    const [searchParams, setSearchParams] = useSearchParams()
    const filters = readFilters(searchParams)
    const url = apiUrl(filters)
    const reviews = useRetainedData(url, '리뷰 목록을 불러오지 못했습니다.')
    const { featured, reload: reloadFeatured } = useFeaturedReview()
    const genreOptions = toGenreOptions(useApiData('/api/genres/preferred').data)
    const withAside = useMediaQuery(WITH_ASIDE_QUERY)
    const listRef = useRef(null)
    const [now] = useState(() => Date.now())

    const order = ORDERS.find((item) => item.key === filters.order)
    useDocumentTitle(order.heading)

    const data = reviews.data
    const content = data?.content ?? []
    const totalPages = data?.totalPages ?? 0
    const filtered = Boolean(filters.type || filters.genre || filters.period)
    // 크게 실은 리뷰는 바로 아래에서 되풀이하지 않음. 조건을 건 목록은 결과가 빠져 보이지 않도록 그대로 둠
    const items = filtered ? content : withoutFeatured(content, featured)
    // 위 머리가 정해지기 전에 목록을 먼저 그리면 같은 리뷰가 사라지며 줄이 밀림
    const deciding = featured === undefined
    const loaded = Boolean(data) && !reviews.error && !deciding
    const firstLoad = !reviews.error && !loaded
    const noReviews = loaded && !reviews.busy && !featured && !filtered && filters.page === 1 && filters.order !== 'trending' && content.length === 0
    const enter = reviews.changed ? 'mb-rise' : 'mb-fade-in'

    const popular = useFeaturedSongs(withAside || noReviews ? POPULAR_SONG_COUNT : null)

    // 여기서 쓴 리뷰가 바로 보이도록, 평가가 저장되면 보던 자리에서 다시 받음
    const { reload } = reviews
    useEffect(() => {
        const refresh = () => {
            reload()
            reloadFeatured()
        }
        window.addEventListener(REVIEW_SAVED_EVENT, refresh)
        return () => window.removeEventListener(REVIEW_SAVED_EVENT, refresh)
    }, [reload, reloadFeatured])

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
    } else if (filters.order === 'trending' && content.length === 0) {
        emptyCopy = { title: '최근 7일 동안 반응을 받은 리뷰가 없습니다', description: '좋아요와 댓글이 모이는 리뷰가 여기에 올라옵니다.', actionLabel: '최신순으로 보기', onAction: () => update({ order: DEFAULT_ORDER }) }
    } else if (filters.order === 'trending') {
        emptyCopy = { title: '요즘 뜨는 리뷰는 위의 한 편뿐입니다', description: '좋아요와 댓글이 모이는 리뷰가 여기에 올라옵니다.', actionLabel: '최신순으로 보기', onAction: () => update({ order: DEFAULT_ORDER }) }
    } else {
        emptyCopy = { title: '아직 다른 리뷰가 없습니다', description: '곡을 찾아 리뷰를 남겨 보세요.', actionLabel: '음악 찾기', actionTo: '/songs' }
    }

    // 위에 크게 실은 리뷰가 있으면 화면 제목은 그쪽(h1 '리뷰')이 맡음
    const Heading = featured ? 'h2' : deciding ? 'p' : 'h1'

    return (
        <>
            {deciding && <FeaturedReviewSkeleton />}
            {featured && <FeaturedReview key={featured.id} review={featured} now={now} />}

            <div className={`mx-auto max-w-[1200px] px-5 pb-8 md:px-10 md:pb-16 ${featured === null ? 'pt-5 md:pt-6' : 'pt-7 lg:pt-10'} ${withAside && !noReviews ? 'grid grid-cols-[minmax(0,1fr)_300px] gap-x-12 xl:grid-cols-[minmax(0,1fr)_320px] xl:gap-x-[72px]' : ''}`}>
                <section ref={listRef} aria-label={order.heading} className="min-w-0 scroll-mt-24">
                    <Heading className="text-headline-sm font-bold leading-[1.3] tracking-[-0.02em] text-mb-text">{noReviews ? '리뷰' : order.heading}</Heading>
                    {noReviews ? <div className="mt-4"><NoReviews popular={popular} /></div> : (
                        <div role="group" aria-label="리뷰 조건" className="mb-4 mt-3">
                            <FilterBar onReset={filtered ? resetFilters : null}>
                                <Select variant="sort" label="정렬" value={filters.order} display={order.short} options={ORDER_OPTIONS} onChange={(next) => update({ order: next })} />
                                <Select variant="filter" label="유형" value={filters.type} options={TYPE_OPTIONS} onChange={(type) => update({ type })} />
                                {hasCatalogFilters(filters) && (
                                    <>
                                        <Select variant="filter" label="장르" value={filters.genre} options={genreOptions} onChange={(genre) => update({ genre })} />
                                        <Select variant="filter" label="발매 연도" value={filters.period} display={periodLabel(filters.period)} options={DECADE_OPTIONS} onChange={(period) => update({ period })} />
                                    </>
                                )}
                            </FilterBar>
                        </div>
                    )}

                    {reviews.error && (
                        <div className="flex flex-wrap items-center gap-2">
                            <ErrorNotice>리뷰 목록을 불러오지 못했습니다.</ErrorNotice>
                            <Button variant="ghost" className="h-11 px-3" onClick={reviews.retry}>다시 시도</Button>
                            {filtered && <Button variant="ghost" className="h-11 px-3" onClick={resetFilters}>필터 초기화</Button>}
                        </div>
                    )}

                    {firstLoad && <ReviewLineSkeleton />}

                    {loaded && !noReviews && items.length === 0 && (
                        <EmptyState className={`mb-results ${reviews.busy ? '' : enter}`} {...emptyCopy} />
                    )}

                    {loaded && items.length > 0 && (
                        <div className="mb-results" aria-busy={reviews.busy}>
                            <FeedList key={reviews.url} className={enter}>
                                {items.map((review) => {
                                    const item = reviewAsFeedItem(review)
                                    return (
                                        <li key={review.id}>
                                            {review.moreReviews ? (
                                                <FoldedReviews as={ReviewLine} item={item} more={review.moreReviews} now={now} skeleton={<ReviewLineSkeleton count={3} />} />
                                            ) : <FeedItem as={ReviewLine} item={item} now={now} />}
                                        </li>
                                    )
                                })}
                            </FeedList>
                            <div className="mt-8">
                                <Pagination page={filters.page} totalPages={totalPages} onChange={changePage} label="리뷰 페이지" />
                            </div>
                        </div>
                    )}
                </section>

                {withAside && !noReviews && (
                    // 세로가 낮은 화면에서는 아래쪽 곡이 잘린 채 멈추지 않도록 함께 스크롤
                    <aside aria-label="리뷰 쓰기와 곡 목록" className="self-start [@media(min-height:800px)]:sticky [@media(min-height:800px)]:top-20">
                        <ReviewsAside popular={popular} />
                    </aside>
                )}
            </div>
        </>
    )
}
