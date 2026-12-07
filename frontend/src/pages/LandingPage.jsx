import { Button, SectionHeader, Skeleton } from '../components/ui'
import FlowSection from '../components/home/FlowSection'
import HeroSearch from '../components/home/HeroSearch'
import PopularReviewsSection from '../components/home/PopularReviewsSection'
import RecentSongsSection from '../components/home/RecentSongsSection'
import ReviewTeaser from '../components/home/ReviewTeaser'
import { useApiList } from '../hooks/useApiList'
import useDocumentTitle from '../hooks/useDocumentTitle'

const RECENT_URL = '/api/songs?hasReviews=true&size=12&sort=id,desc'
const TRENDING_REVIEWS_URL = '/api/reviews?order=trending&size=3'
const POPULAR_REVIEWS_URL = '/api/reviews?size=3&sort=likeCount,desc'
const LATEST_REVIEWS_URL = '/api/reviews?size=3&sort=createdAt,desc'
const LATEST_POST_URL = '/api/board?size=1'
// 테스트용 데이터가 섞이지 않도록 iTunes ID가 있는 곡만 쓴다.
const onlyItunes = (songs) => songs.filter((song) => song.itunesTrackId)

export default function LandingPage() {
    useDocumentTitle(null)
    const songs = useApiList(RECENT_URL, onlyItunes)
    const trending = useApiList(TRENDING_REVIEWS_URL)
    // 최근 7일 반응이 없거나 불러오지 못하면 전체 기간 인기 리뷰로 대신함
    const fallbackToPopular = trending.state === 'error' || (trending.state === 'ready' && trending.items.length === 0)
    const popular = useApiList(fallbackToPopular ? POPULAR_REVIEWS_URL : null)
    const featured = fallbackToPopular ? popular : trending
    const latest = useApiList(LATEST_REVIEWS_URL)
    const latestPost = useApiList(LATEST_POST_URL)

    const teasers = featured.items.slice(0, 2)
    const showTeasers = featured.state === 'ready' && teasers.length > 0
    const loadingTeasers = featured.state === 'loading'
    const sideVisible = showTeasers || loadingTeasers
    const flowLoading = songs.state === 'loading' || featured.state === 'loading' || latestPost.state === 'loading'

    return (
        <div>
            <div className="mx-auto max-w-[1200px] px-4 md:px-6">
                {/* grid-cols-1은 minmax(0,1fr) 한 열이라 열 최소 폭 0. 기본 auto 열이면 리뷰 미리보기의 긴 곡명이 말줄임 전 길이만큼 열을 넓혀 휴대폰에서 화면 밖으로 밀림 */}
                <section className={`grid grid-cols-1 gap-10 py-12 md:py-16 lg:gap-12 ${sideVisible ? 'lg:grid-cols-[minmax(0,7fr)_minmax(0,5fr)] lg:items-center' : 'justify-items-center text-center'}`}>
                    <div className={sideVisible ? '' : 'flex flex-col items-center'}>
                        <h1 className="text-headline font-bold leading-tight text-mb-text min-[360px]:text-display-sm sm:text-display-lg">
                            곡을 찾고,<br />평점과 리뷰를 남기고,<br />함께 이야기하세요.
                        </h1>
                        <p className="mt-4 max-w-md text-mb-text-2">
                            iTunes에서 곡을 검색해 평점과 리뷰를 남기고, 커뮤니티 글과 댓글로 다른 리스너와 이야기합니다.
                        </p>
                        <HeroSearch className="mt-8 w-full max-w-lg" />
                        <Button to="/signup" className="mt-4 h-12 px-6">무료로 시작하기</Button>
                    </div>
                    {sideVisible && (
                        <section aria-busy={loadingTeasers || undefined}>
                            {/* 어느 목록인지 정해진 뒤에만 제목을 보여 '요즘 뜨는'↔'인기' 문구가 바뀌어 보이지 않게 함 */}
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
                    <FlowSection
                        song={songs.items[0]}
                        review={showTeasers ? featured.items[0] : undefined}
                        post={latestPost.items[0]}
                        loading={flowLoading}
                    />
                    <RecentSongsSection songs={songs.items} state={songs.state} onRetry={songs.retry} />
                    <PopularReviewsSection
                        title="최근 리뷰"
                        reviews={latest.items}
                        state={latest.state}
                        onRetry={latest.retry}
                        moreTo="/reviews"
                    />

                    <section aria-labelledby="closing-title" className="flex flex-col items-center rounded-lg bg-mb-surface px-4 py-12 text-center">
                        <h2 id="closing-title" className="text-2xl font-bold text-mb-text">평점 하나부터 남겨 보세요</h2>
                        <Button to="/signup" className="mt-6 h-12 px-6">무료로 시작하기</Button>
                    </section>
                </div>
            </div>
        </div>
    )
}
