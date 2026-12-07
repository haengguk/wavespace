import { useEffect, useRef } from 'react'
import { X } from 'lucide-react'
import { CoverArt, ErrorNotice, RatingInput } from '../ui'

// item: { trackId, title, artist, imageUrl }, entry: { reviewId, rating } | undefined
export default function OnboardingRateCard({ item, entry, busy, error, onRate, onClear, onOpenReview }) {
    const rating = entry?.rating || 0
    const cover = item.imageUrl?.replace('100x100', '300x300')
    const coverButtonRef = useRef(null)
    const clearingRef = useRef(false)

    // 지우기가 끝나면 단추가 사라지므로 초점을 같은 카드의 표지 단추로 이동
    useEffect(() => {
        if (rating > 0 || !clearingRef.current) return
        clearingRef.current = false
        coverButtonRef.current?.focus()
    }, [rating])

    const clear = () => {
        if (busy) return
        clearingRef.current = true
        onClear()
    }

    return (
        <li className="min-w-0">
            <div className="relative">
                <button
                    ref={coverButtonRef}
                    type="button"
                    onClick={onOpenReview}
                    aria-label={`${item.title} 감상 남기기`}
                    className="block w-full rounded-lg"
                >
                    <CoverArt src={cover} alt="" className="w-full !rounded-lg" />
                </button>
                {rating > 0 && (
                    // 처리 중에도 disabled 대신 aria-disabled. disabled가 되면 초점이 풀려 실패 시 제자리로 못 돌아옴
                    <button
                        type="button"
                        onClick={clear}
                        aria-disabled={busy || undefined}
                        aria-label={`${item.title} 평가 지우기`}
                        className="mb-press absolute right-1.5 top-1.5 flex h-6 w-6 items-center justify-center rounded-full bg-mb-surface text-mb-text-2 before:absolute before:-inset-2.5 before:content-[''] hover:text-mb-text aria-disabled:cursor-not-allowed aria-disabled:opacity-50"
                    >
                        <X className="h-3.5 w-3.5" aria-hidden="true" />
                    </button>
                )}
            </div>
            <p className="mt-2 truncate text-title font-semibold text-mb-text">{item.title}</p>
            <p className="truncate text-sm text-mb-text-2">{item.artist}</p>
            <RatingInput
                value={rating}
                size={18}
                half={false}
                disabled={busy}
                label={`${item.title} 평점`}
                onChange={onRate}
                className="mt-1"
            />
            <p className="text-sm text-mb-text-2">{rating > 0 ? '평가함' : '눌러서 평가'}</p>
            <ErrorNotice className="mt-1">{error}</ErrorNotice>
        </li>
    )
}
