import { Star } from 'lucide-react'
import { Button, Card, EmptyState, ErrorNotice, RatingHistogram, SegmentedControl, Skeleton } from '../ui'
import { formatAverage } from '../../utils/rating'
import { hasReviewText } from '../../utils/reviewText'
import { ARTIST_REVIEW_SORTS } from './useArtistReviews'

function LoadError({ onRetry, className = '', children }) {
    return (
        <div className={`flex items-center gap-2 ${className}`}>
            <ErrorNotice>{children}</ErrorNotice>
            <Button variant="ghost" size="sm" onClick={onRetry}>다시 시도</Button>
        </div>
    )
}

// 별점 분포 카드. 평가가 없으면 분포 대신 빈 상태가 대신 말하므로 그리지 않음
function DistributionCard({ reviews }) {
    const { summary, ratings } = reviews
    if (ratings.state === 'error' && !summary) {
        return <LoadError onRetry={ratings.retry}>별점 분포를 불러오지 못했습니다.</LoadError>
    }
    if (!summary) return <Skeleton height={168} borderRadius={8} />
    if (summary.reviewCount === 0) return null
    return (
        <Card>
            <div className="mb-3 flex items-baseline justify-between gap-3">
                <h2 className="text-lg font-semibold text-mb-text">별점 분포</h2>
                <p className="flex items-center gap-1 text-sm text-mb-text-2 tabular-nums">
                    <Star className="h-3.5 w-3.5 fill-mb-star text-mb-star-edge" aria-hidden="true" />
                    <b className="font-semibold text-mb-text">{formatAverage(summary.averageRating)}</b> / 5 · 평가 {summary.reviewCount}
                </p>
            </div>
            <RatingHistogram distribution={summary.distribution} />
        </Card>
    )
}

// 아티스트 리뷰 탭: 분포(lg부터는 옆 칸 정보 카드에 있어 생략) → 정렬 → 내 리뷰(글이 있을 때만) → 다른 사람 리뷰
// unavailable: 아티스트 ID를 확인하지 못해 평가를 읽거나 쓸 수 없는 상태
export default function ArtistReviewsTab({ reviews, unavailable = false }) {
    if (unavailable) {
        return (
            <EmptyState
                title="이 아티스트의 평가를 불러올 수 없습니다"
                description="아티스트를 확인하지 못했습니다. 곡이나 앨범 화면에서 아티스트 이름을 눌러 다시 들어와 주세요."
            />
        )
    }
    const { list, myReview, renderReview, sort, setSort, writeLabel, openDialog, reviewCount } = reviews
    const others = myReview ? list.items.filter((review) => review.id !== myReview.id) : list.items
    const showMyReview = hasReviewText(myReview)
    const hasLoaded = list.items.length > 0
    const waiting = list.loading && !hasLoaded
    const empty = !waiting && !list.error && !showMyReview && others.length === 0

    return (
        <section aria-labelledby="artist-reviews-heading">
            <h2 id="artist-reviews-heading" className="sr-only">아티스트 리뷰</h2>
            <div className="lg:hidden"><DistributionCard reviews={reviews} /></div>

            {!empty && <SegmentedControl className="mt-6 w-fit lg:mt-0" label="리뷰 정렬" value={sort} onChange={setSort} items={ARTIST_REVIEW_SORTS} />}

            {/* 빈 상태에서는 위에 분포가 보일 때만 간격 */}
            <div className={`grid gap-3 ${!empty ? 'mt-4' : reviews.summary?.reviewCount === 0 ? '' : 'mt-4 lg:mt-0'}`}>
                {showMyReview && renderReview(myReview, 'my-review')}
                {waiting && <Skeleton height={140} borderRadius={8} />}
                {list.error && !hasLoaded && (
                    <LoadError onRetry={list.reload}>리뷰를 불러오지 못했습니다. 잠시 후 다시 시도해 주세요.</LoadError>
                )}
                {empty && (
                    <EmptyState
                        title={reviewCount > 0 ? '아직 글로 남긴 리뷰가 없습니다' : '아직 이 아티스트의 리뷰가 없습니다'}
                        description={reviewCount > 0 ? '별점만 남긴 평가는 분포에 모입니다.' : '별점과 글로 첫 평가를 남겨 보세요.'}
                        actionLabel={writeLabel}
                        onAction={openDialog}
                    />
                )}
                {others.map((review) => renderReview(review))}
            </div>
            {/* 이어 받기 실패는 받은 리뷰를 그대로 두고 더 보기 자리에서 알림 */}
            {list.error && hasLoaded && (
                <LoadError onRetry={list.loadMore} className="mt-4 justify-center">리뷰를 더 불러오지 못했습니다.</LoadError>
            )}
            {!list.last && !list.error && others.length > 0 && (
                <div className="mt-4 flex justify-center">
                    <Button variant="secondary" loading={list.loading} onClick={list.loadMore}>더 보기</Button>
                </div>
            )}
        </section>
    )
}
