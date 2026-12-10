import { Star } from 'lucide-react'
import { Button, Card, EmptyState, ErrorNotice, RatingHistogram, SegmentedControl, Skeleton } from '../ui'
import { formatAverage } from '../../utils/rating'
import { ARTIST_REVIEW_SORTS } from './useArtistReviews'

function LoadError({ onRetry, children }) {
    return (
        <div className="flex items-center gap-2">
            <ErrorNotice>{children}</ErrorNotice>
            <Button variant="ghost" size="sm" onClick={onRetry}>다시 시도</Button>
        </div>
    )
}

// 별점 분포 카드. 평가가 없으면 분포 대신 빈 상태가 대신 말하므로 그리지 않음
function DistributionCard({ reviews }) {
    const { summary, ratings } = reviews
    if (ratings.state === 'error' && !summary) {
        return <LoadError onRetry={ratings.retry}>평점 분포를 불러오지 못했습니다.</LoadError>
    }
    if (!summary) return <Skeleton height={168} borderRadius={8} />
    if (summary.reviewCount === 0) return null
    return (
        <Card>
            <div className="mb-3 flex items-baseline justify-between gap-3">
                <h2 className="text-lg font-semibold text-mb-text">평점 분포</h2>
                <p className="flex items-center gap-1 text-sm text-mb-text-2 tabular-nums">
                    <Star className="h-3.5 w-3.5 fill-mb-star text-mb-star-edge" aria-hidden="true" />
                    <b className="font-semibold text-mb-text">{formatAverage(summary.averageRating)}</b> / 5 · 평가 {summary.reviewCount}
                </p>
            </div>
            <RatingHistogram distribution={summary.distribution} />
        </Card>
    )
}

// 아티스트 리뷰 탭: 분포 → 정렬 → 내 평가 → 다른 사람 리뷰. 앨범 상세 리뷰 탭과 같은 순서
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
    const { list, myReview, renderReview, sort, setSort, writeLabel, openDialog, ready, reviewCount } = reviews
    const others = myReview ? list.items.filter((review) => review.id !== myReview.id) : list.items
    const waiting = !ready || (list.loading && list.items.length === 0)

    return (
        <section aria-labelledby="artist-reviews-heading">
            <h2 id="artist-reviews-heading" className="sr-only">아티스트 리뷰</h2>
            <DistributionCard reviews={reviews} />

            <SegmentedControl className="mt-6 w-fit" label="리뷰 정렬" value={sort} onChange={setSort} items={ARTIST_REVIEW_SORTS} />

            {myReview && (
                <section className="mt-4">
                    <h3 className="mb-2 text-lg font-semibold text-mb-text">내 평가</h3>
                    {renderReview(myReview, 'my-review')}
                </section>
            )}

            <div className="mt-4 grid gap-3">
                {waiting && <Skeleton height={140} borderRadius={8} />}
                {list.error && (
                    <LoadError onRetry={list.items.length === 0 ? list.reload : list.loadMore}>리뷰를 불러오지 못했습니다. 잠시 후 다시 시도해 주세요.</LoadError>
                )}
                {!waiting && !list.error && others.length === 0 && !myReview && (
                    <EmptyState
                        title={reviewCount > 0 ? '아직 글로 남긴 리뷰가 없습니다' : '아직 이 아티스트의 리뷰가 없습니다'}
                        description={reviewCount > 0 ? '별점만 남긴 평가는 위 분포에 모입니다.' : '별점과 글로 첫 평가를 남겨 보세요.'}
                        actionLabel={writeLabel}
                        onAction={openDialog}
                    />
                )}
                {others.map((review) => renderReview(review))}
            </div>
            {!list.last && !list.error && others.length > 0 && (
                <div className="mt-4 flex justify-center">
                    <Button variant="secondary" loading={list.loading} onClick={list.loadMore}>더 보기</Button>
                </div>
            )}
        </section>
    )
}
