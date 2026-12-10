import { Link } from 'react-router-dom'
import { Button, CoverArt, CoverCard, SectionHeader, Skeleton } from '../components/ui'
import HeroSearch from '../components/home/HeroSearch'
import PopularReviewsSection from '../components/home/PopularReviewsSection'
import RecentSongsSection from '../components/home/RecentSongsSection'
import ReviewTeaser from '../components/home/ReviewTeaser'
import { useApiData } from '../hooks/useApiData'
import { useApiList } from '../hooks/useApiList'
import useDocumentTitle from '../hooks/useDocumentTitle'
import { formatReleaseDay, recordTypeLabel, splitReleaseName } from '../utils/release'
import { artistSubjectPath } from '../utils/reviewSubject'

const RECENT_URL = '/api/songs?hasReviews=true&size=12&sort=id,desc'
const NEW_RELEASES_URL = '/api/albums/new-releases?sort=hot&type=album&size=6'
const TRENDING_REVIEWS_URL = '/api/reviews?order=trending&size=3'
const POPULAR_REVIEWS_URL = '/api/reviews?size=3&sort=likeCount,desc'
const LATEST_REVIEWS_URL = '/api/reviews?size=3&sort=createdAt,desc'
const SHELF_GRID = 'grid grid-cols-2 gap-4 md:grid-cols-3 lg:grid-cols-6'
// 테스트용 데이터가 섞이지 않도록 iTunes ID가 있는 곡만 사용
const onlyItunes = (songs) => songs.filter((song) => song.itunesTrackId)

function releaseMeta(item) {
    const kind = recordTypeLabel(item.recordType)
    return [
        formatReleaseDay(item.releaseDate),
        kind && kind !== '앨범' ? kind : null,
        item.chartRank ? `차트 ${item.chartRank}위` : null,
    ].filter(Boolean).join(' · ')
}

// 리뷰가 아직 비어 있을 때 첫 화면 오른쪽에 세우는 6장 커버 진열대
function HeroReleaseWall({ items }) {
    return (
        <section aria-label="새로 나온 앨범 미리보기">
            <SectionHeader title="새로 나온 앨범" to="/new-releases" />
            <div className="grid grid-cols-3 gap-3 rounded-xl border border-mb-border/80 bg-mb-surface p-3.5">
                {items.map((item) => {
                    const { title } = splitReleaseName(item.title)
                    return (
                        <Link
                            key={item.itunesCollectionId}
                            to={`/albums/${item.itunesCollectionId}`}
                            className="group block min-w-0 rounded"
                        >
                            <CoverArt
                                src={item.imageUrl?.replace('100x100', '300x300')}
                                alt=""
                                className="mb-cover-lift w-full"
                            />
                            <p className="mt-1.5 truncate text-sm font-semibold text-mb-text group-hover:underline">{title}</p>
                            <p className="truncate text-sm text-mb-text-2">{item.artist}</p>
                        </Link>
                    )
                })}
            </div>
        </section>
    )
}

function NewReleasesShelf({ items }) {
    if (items.length === 0) return null
    return (
        <section>
            <SectionHeader title="새로 나온 앨범" to="/new-releases" />
            <div className={SHELF_GRID}>
                {items.map((item) => {
                    const { title } = splitReleaseName(item.title)
                    return (
                        <CoverCard
                            key={item.itunesCollectionId}
                            to={`/albums/${item.itunesCollectionId}`}
                            cover={item.imageUrl?.replace('100x100', '300x300')}
                            title={title}
                            artist={item.artist}
                            artistTo={artistSubjectPath(item.artist)}
                            averageRating={item.averageRating}
                            reviewCount={item.ratingCount}
                            meta={releaseMeta(item)}
                        />
                    )
                })}
            </div>
        </section>
    )
}

export default function LandingPage() {
    useDocumentTitle(null)
    const songs = useApiList(RECENT_URL, onlyItunes)
    const releases = useApiData(NEW_RELEASES_URL)
    const trending = useApiList(TRENDING_REVIEWS_URL)
    // 최근 7일 반응이 없거나 불러오지 못하면 전체 기간 인기 리뷰로 대체
    const fallbackToPopular = trending.state === 'error' || (trending.state === 'ready' && trending.items.length === 0)
    const popular = useApiList(fallbackToPopular ? POPULAR_REVIEWS_URL : null)
    const featured = fallbackToPopular ? popular : trending
    const latest = useApiList(LATEST_REVIEWS_URL)

    const releaseItems = Array.isArray(releases.data?.items) ? releases.data.items.slice(0, 6) : []
    const teasers = featured.items.slice(0, 2)
    const showTeasers = featured.state === 'ready' && teasers.length > 0
    const loadingTeasers = featured.state === 'loading'
    const showHeroWall = !loadingTeasers && !showTeasers && releaseItems.length > 0
    const sideVisible = showTeasers || loadingTeasers || showHeroWall

    return (
        <div>
            <div className="mx-auto max-w-[1200px] px-4 md:px-6">
                {/* grid-cols-1은 minmax(0,1fr) 한 열이라 열 최소 폭 0. 기본 auto 열이면 리뷰 미리보기의 긴 곡명이 말줄임 전 길이만큼 열을 넓혀 휴대폰에서 화면 밖으로 밀림 */}
                {/* 높이 560px 이하 창은 헤더·하단 탭을 빼면 330px 남짓이라 위 여백과 제목 크기를 줄여 가입 단추까지 첫 화면에 둠 */}
                <section className={`grid grid-cols-1 gap-10 py-12 md:py-16 lg:gap-12 [@media(max-height:560px)]:py-6 ${sideVisible ? 'lg:grid-cols-[minmax(0,7fr)_minmax(0,5fr)] lg:items-center' : 'justify-items-center text-center'}`}>
                    <div className={sideVisible ? '' : 'flex w-full min-w-0 flex-col items-center'}>
                        {/* 둘째 줄은 강제 줄바꿈 없이 폭에 맞춰 나눔. 640px 이상은 두 줄 */}
                        <h1 className="text-headline font-bold leading-tight text-mb-text min-[360px]:text-display-sm sm:text-display-lg sm:[@media(max-height:560px)]:text-display-sm">
                            들은 음악을 기록하고,<br />취향이 닿는 리뷰를 만나세요.
                        </h1>
                        <p className="mt-4 max-w-md text-mb-text-2">
                            좋아하는 곡과 앨범에 별점과 한 줄 평을 남기고, 리스트와 댓글로 다른 리스너와 이야기를 나눕니다.
                        </p>
                        <HeroSearch className="mt-8 w-full max-w-lg" />
                        <div className="mt-4 flex flex-wrap items-center gap-2.5">
                            <Button to="/signup" className="h-12 px-6">가입하고 평가 남기기</Button>
                            <Button variant="secondary" to="/rankings" className="h-12 px-5">순위 둘러보기</Button>
                        </div>
                    </div>
                    {showHeroWall ? (
                        <HeroReleaseWall items={releaseItems} />
                    ) : sideVisible && (
                        <section aria-busy={loadingTeasers || undefined}>
                            {/* 어느 목록인지 정해진 뒤에만 제목을 보여 '요즘 뜨는'↔'인기' 문구가 바뀌어 보이지 않도록 함 */}
                            {showTeasers && (
                                fallbackToPopular
                                    ? <SectionHeader title="인기 리뷰" to="/reviews" />
                                    : <SectionHeader title="요즘 뜨는 리뷰" to="/reviews?order=trending" />
                            )}
                            <div className="space-y-4">
                                {loadingTeasers
                                    ? Array.from({ length: 2 }, (_, i) => <Skeleton key={i} height={176} borderRadius={8} />)
                                    : teasers.map((review) => <ReviewTeaser key={review.id} review={review} />)}
                            </div>
                        </section>
                    )}
                </section>

                <div className="space-y-12 pb-12">
                    {!showHeroWall && <NewReleasesShelf items={releaseItems} />}
                    <RecentSongsSection songs={songs.items} state={songs.state} onRetry={songs.retry} />
                    <PopularReviewsSection
                        title="최근 리뷰"
                        reviews={latest.items}
                        state={latest.state}
                        onRetry={latest.retry}
                        moreTo="/reviews"
                    />

                    <section aria-labelledby="closing-title" className="flex flex-col items-center rounded-lg border border-mb-border/80 bg-mb-surface px-6 py-12 text-center">
                        <h2 id="closing-title" className="text-2xl font-bold text-mb-text">오늘 들은 한 곡부터 남겨 보세요</h2>
                        <p className="mt-2 text-mb-text-2">별점 하나만 남겨도 나만의 음악 기록이 쌓이기 시작합니다.</p>
                        <div className="mt-6 flex flex-wrap items-center justify-center gap-2.5">
                            <Button to="/signup" className="h-12 px-6">가입하고 평가 남기기</Button>
                            <Button variant="secondary" to="/songs" className="h-12 px-5">음악 찾기</Button>
                        </div>
                    </section>
                </div>
            </div>
        </div>
    )
}
