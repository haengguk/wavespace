import { Button, EmptyState, ErrorNotice, SegmentedControl } from '../ui'
import { RatingOnlyLine, RatingOnlyList } from '../review/RatingOnlyPeople'
import ReviewRows from '../review/ReviewRows'
import RatingDistributionCard from '../song/RatingDistributionCard'
import RatingFilterChip from '../song/RatingFilterChip'
import { formatRating, roundToHalf } from '../../utils/rating'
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

// 아티스트 리뷰 탭: 분포(lg부터는 옆 칸 정보 카드에 있어 생략) → 정렬·별점 필터 → 내 리뷰(글이 있을 때만) → 다른 사람 리뷰
// unavailable: 아티스트 ID를 확인하지 못해 평가를 읽거나 쓸 수 없는 상태
// myRating: 분포 카드 안에 붙일 내 평점. 옆 칸에 내 평점이 있는 lg부터는 넘기지 않음
// ratingFilter: 고른 별점(없으면 null)
export default function ArtistReviewsTab({ reviews, unavailable = false, myRating = null, ratingFilter = null, onSelectRating, onClearRating }) {
    if (unavailable) {
        return (
            <EmptyState
                title="이 아티스트의 평가를 불러올 수 없습니다"
                description="아티스트를 확인하지 못했습니다. 곡이나 앨범 화면에서 아티스트 이름을 눌러 다시 들어와 주세요."
            />
        )
    }
    const { summary, ratings, list, ratingOnly, myReview, reviewProps, reviewRowsRef, sort, setSort, writeLabel, openDialog, reviewCount } = reviews
    const others = myReview ? list.items.filter((review) => review.id !== myReview.id) : list.items
    // 목록은 서버가 별점으로 거르고, 따로 받은 내 리뷰만 여기서 같은 기준으로 확인
    const showMyReview = hasReviewText(myReview) && (ratingFilter == null || roundToHalf(Number(myReview.rating)) === ratingFilter)
    const hasLoaded = list.items.length > 0
    const waiting = list.loading && !hasLoaded
    const nothing = !waiting && !list.error && !showMyReview && others.length === 0
    const empty = nothing && ratingFilter == null

    return (
        <section aria-labelledby="artist-reviews-heading">
            <h2 id="artist-reviews-heading" className="sr-only">아티스트 리뷰</h2>
            <RatingDistributionCard
                className="lg:hidden"
                summary={summary}
                failed={ratings.state === 'error'}
                onRetry={ratings.retry}
                selectedRating={ratingFilter}
                onSelectRating={onSelectRating}
            >
                {myRating}
            </RatingDistributionCard>

            {!empty && (
                <div className="mt-6 flex flex-wrap items-center justify-between gap-2 lg:mt-0">
                    <SegmentedControl label="리뷰 정렬" value={sort} onChange={setSort} items={ARTIST_REVIEW_SORTS} />
                    <RatingFilterChip rating={ratingFilter} onClear={onClearRating} />
                </div>
            )}
            {!nothing && <RatingOnlyLine people={ratingOnly} waiting={waiting} />}

            {/* 빈 상태에서는 위에 분포나 내 평점이 보일 때만 간격 */}
            <div className={!empty ? 'mt-4' : summary?.reviewCount === 0 && !myRating ? '' : 'mt-4 lg:mt-0'}>
                <ReviewRows listRef={reviewRowsRef} myReview={showMyReview ? myReview : null} reviews={others} reviewProps={reviewProps} loading={waiting} />
                {list.error && !hasLoaded && (
                    <LoadError onRetry={list.reload} className={showMyReview ? 'mt-4' : ''}>리뷰를 불러오지 못했습니다. 잠시 후 다시 시도해 주세요.</LoadError>
                )}
                {empty && (
                    <EmptyState
                        title={reviewCount > 0 ? '아직 글로 남긴 리뷰가 없습니다' : '아직 이 아티스트의 리뷰가 없습니다'}
                        description={reviewCount > 0 ? '이 아티스트의 첫 리뷰를 남겨 보세요.' : '별점과 글로 첫 평가를 남겨 보세요.'}
                        actionLabel={writeLabel}
                        onAction={openDialog}
                    />
                )}
                {nothing && (
                    <RatingOnlyList
                        people={ratingOnly}
                        className={empty ? 'mt-10' : ''}
                        empty={ratingFilter != null && (
                            <EmptyState
                                title={`${formatRating(ratingFilter)}점 리뷰가 없습니다`}
                                description="필터를 해제하면 모든 별점의 리뷰를 볼 수 있습니다."
                                actionLabel="전체 리뷰 보기"
                                onAction={onClearRating}
                            />
                        )}
                    />
                )}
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
