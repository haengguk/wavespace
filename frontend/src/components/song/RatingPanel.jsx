import { useState } from 'react'
import { Star } from 'lucide-react'
import { Button, ErrorNotice, RatingInput, RollingNumber, Skeleton } from '../ui'
import { formatAverage, formatRating } from '../../utils/rating'

function Stat({ label, icon, value, suffix, onClick }) {
    const valueNode = (
        <>
            {icon}
            <span>
                {value == null ? '—' : <RollingNumber value={value} />}
                {suffix && value != null && <span className="font-normal text-mb-text-2"> {suffix}</span>}
            </span>
        </>
    )
    if (onClick) {
        return (
            <div className="relative flex flex-col-reverse items-center rounded-md px-2 py-0.5 text-center transition-colors hover:bg-mb-surface-2 sm:px-3">
                <dt className="mt-0.5 text-sm text-mb-text-2">{label}</dt>
                <dd className="flex items-center justify-center gap-1 whitespace-nowrap text-section font-bold leading-tight text-mb-text sm:gap-1.5 sm:text-headline-sm">
                    <button
                        type="button"
                        onClick={onClick}
                        aria-label={`${label} ${value ?? 0}, 리뷰 목록 보기`}
                        className="inline-flex items-center justify-center gap-1 rounded after:absolute after:inset-0 after:content-[''] focus-visible:outline-offset-2 sm:gap-1.5"
                    >
                        {valueNode}
                    </button>
                </dd>
            </div>
        )
    }
    return (
        <div className="flex flex-col-reverse px-2 py-0.5 text-center sm:px-3 first:pl-0 last:pr-0">
            <dt className="mt-0.5 text-sm text-mb-text-2">{label}</dt>
            <dd className="flex items-center justify-center gap-1 whitespace-nowrap text-section font-bold leading-tight text-mb-text sm:gap-1.5 sm:text-headline-sm">
                {valueNode}
            </dd>
        </div>
    )
}

// 총 리뷰·평균·내 평점 아래에 1클릭 즉시 별점과 리뷰 작성·삭제 단추 배치
export default function RatingPanel({
    summary,
    failed,
    onRetry,
    myRating,
    writeLabel,
    onWrite,
    onShowReviews,
    onDelete,
    deleting = false,
    locked = false,
    onQuickRate,
    ratingBusy = false,
    ratingError = '',
    children,
}) {
    const [confirming, setConfirming] = useState(false)
    const hasRatings = Boolean(summary) && summary.reviewCount > 0
    const canDelete = Boolean(myRating && onDelete)

    const confirmDelete = async () => {
        await onDelete?.()
        setConfirming(false)
    }

    return (
        <div>
            {summary ? (
                <dl className="grid grid-cols-3 divide-x divide-mb-border">
                    <Stat label="총 리뷰" value={summary.reviewCount} onClick={onShowReviews} />
                    <Stat
                        label="평균 평점"
                        icon={<Star className="h-4 w-4 shrink-0 fill-mb-star sm:h-5 sm:w-5 text-mb-star-edge" aria-hidden="true" />}
                        value={hasRatings ? formatAverage(summary.averageRating) : null}
                        suffix="/ 5"
                    />
                    <Stat
                        label="내 평점"
                        icon={<Star className={`h-4 w-4 shrink-0 sm:h-5 sm:w-5 ${myRating ? 'fill-mb-star text-mb-star-edge' : 'fill-mb-border text-mb-border'}`} aria-hidden="true" />}
                        value={myRating ? formatRating(myRating) : null}
                        suffix="/ 5"
                    />
                </dl>
            ) : failed ? (
                <div className="flex items-center gap-2">
                    <ErrorNotice>평점 정보를 불러오지 못했습니다.</ErrorNotice>
                    <Button variant="ghost" size="sm" onClick={onRetry}>다시 시도</Button>
                </div>
            ) : (
                <Skeleton height={58} />
            )}
            {children}
            {onQuickRate && (
                <div className="mt-3 border-t border-mb-border/80 pt-2.5 sm:mt-4 sm:pt-3">
                    <div className="flex items-center justify-between gap-2 text-sm text-mb-text-2">
                        <span>{myRating ? '별을 누르거나 밀어 수정' : '별을 누르거나 밀어 바로 평가'}</span>
                        {ratingBusy && <span aria-live="polite">저장 중</span>}
                    </div>
                    <div className="mt-0.5 flex justify-center sm:mt-1">
                        <RatingInput
                            value={myRating || 0}
                            size={24}
                            disabled={ratingBusy || deleting || locked}
                            label="바로 별점 남기기"
                            onChange={onQuickRate}
                        />
                    </div>
                    <ErrorNotice className="mt-1 text-center">{ratingError}</ErrorNotice>
                </div>
            )}
            {canDelete && confirming ? (
                <div className="mt-3 flex min-h-11 items-center justify-between gap-2 rounded-lg border border-mb-border bg-mb-surface-2 px-3 py-1">
                    <span className="text-sm font-medium text-mb-text">내 평가를 삭제하시겠습니까?</span>
                    <div className="flex items-center gap-1">
                        <Button
                            variant="ghost"
                            size="sm"
                            loading={deleting}
                            className="text-mb-danger hover:text-mb-danger"
                            onClick={confirmDelete}
                        >
                            삭제
                        </Button>
                        <Button variant="ghost" size="sm" disabled={deleting} onClick={() => setConfirming(false)}>
                            취소
                        </Button>
                    </div>
                </div>
            ) : (
                <div className="mt-3 flex items-center gap-2">
                    <Button className="flex-1" disabled={deleting || locked} onClick={onWrite}>
                        <Star className="h-4 w-4 fill-current" aria-hidden="true" />
                        {writeLabel}
                    </Button>
                    {canDelete && (
                        <Button variant="danger" disabled={ratingBusy || deleting || locked} onClick={() => setConfirming(true)}>
                            삭제
                        </Button>
                    )}
                </div>
            )}
        </div>
    )
}
