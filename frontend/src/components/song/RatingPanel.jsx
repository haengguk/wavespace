import { Star } from 'lucide-react'
import { Button, ErrorNotice, RollingNumber, Skeleton } from '../ui'
import { formatAverage, formatRating } from '../../utils/rating'

function Stat({ label, icon, value, suffix }) {
    return (
        <div className="flex flex-col-reverse px-2 text-center sm:px-3 first:pl-0 last:pr-0">
            <dt className="mt-1 text-sm text-mb-text-2">{label}</dt>
            <dd className="flex items-center justify-center gap-1 whitespace-nowrap text-section font-bold sm:gap-1.5 sm:text-headline-sm leading-tight text-mb-text">
                {icon}
                <span>
                    {value == null ? '—' : <RollingNumber value={value} />}
                    {suffix && value != null && <span className="font-normal text-mb-text-2"> {suffix}</span>}
                </span>
            </dd>
        </div>
    )
}

// 총 평가·평균·내 평점을 카드 없이 나란히 두고 아래에 평가 버튼
export default function RatingPanel({ summary, failed, onRetry, myRating, writeLabel, onWrite, children }) {
    const hasRatings = Boolean(summary) && summary.reviewCount > 0

    return (
        <div>
            {summary ? (
                <dl className="grid grid-cols-3 divide-x divide-mb-border">
                    <Stat label="총 평가" value={summary.reviewCount} />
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
            <Button className="mt-4 w-full" onClick={onWrite}>
                <Star className="h-4 w-4 fill-current" aria-hidden="true" />
                {writeLabel}
            </Button>
        </div>
    )
}
