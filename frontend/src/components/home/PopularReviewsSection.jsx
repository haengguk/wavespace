import { Link } from 'react-router-dom'
import { ChevronRight } from 'lucide-react'
import { Button, EmptyState, ErrorNotice, ReviewCard, SectionHeader, Skeleton } from '../ui'

export default function PopularReviewsSection({ reviews, state, onRetry, title = '인기 리뷰', moreTo, moreLabel = '리뷰 더 보기' }) {
    return (
        <section>
            <SectionHeader title={title} />
            {state === 'error' && (
                <div className="flex items-center gap-2">
                    <ErrorNotice>리뷰를 불러오지 못했습니다.</ErrorNotice>
                    <Button variant="ghost" className="h-11 px-3" onClick={onRetry}>다시 시도</Button>
                </div>
            )}
            {state === 'loading' && (
                <div className="grid grid-cols-1 gap-4 md:grid-cols-3" aria-busy="true">
                    {Array.from({ length: 3 }, (_, i) => <Skeleton key={i} height={300} borderRadius={8} />)}
                </div>
            )}
            {state === 'ready' && reviews.length === 0 && (
                <EmptyState title="아직 리뷰가 없습니다" description="마음에 남은 곡에 첫 리뷰를 써 보세요." actionLabel="음악 찾기" actionTo="/songs" />
            )}
            {state === 'ready' && reviews.length > 0 && (
                <div className="grid grid-cols-1 items-start gap-4 md:grid-cols-3">
                    {reviews.map((review) => (
                        <ReviewCard
                            key={review.id}
                            review={review}
                            showSong
                            songTo={review.songItunesTrackId || review.songId ? `/songs/${review.songItunesTrackId || review.songId}` : undefined}
                            songTitle={review.songTitle}
                            songArtist={review.songArtist}
                            songCover={review.songImageUrl}
                        />
                    ))}
                </div>
            )}
            {moreTo && state === 'ready' && reviews.length > 0 && (
                <div className="mt-2 flex justify-end">
                    <Link
                        to={moreTo}
                        className="mb-more inline-flex min-h-11 items-center gap-1 rounded text-body font-medium text-mb-accent-text hover:underline"
                    >
                        {moreLabel}
                        <ChevronRight className="mb-more-arrow h-4 w-4" aria-hidden="true" />
                    </Link>
                </div>
            )}
        </section>
    )
}
