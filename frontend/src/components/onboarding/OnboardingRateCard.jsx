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
            <button
                ref={coverButtonRef}
                type="button"
                onClick={onOpenReview}
                aria-label={`${item.title} 평가 남기기`}
                className="block w-full rounded-lg"
            >
                <CoverArt src={cover} alt="" className="w-full !rounded-lg" />
            </button>
            <p className="mt-2 truncate text-title font-semibold text-mb-text">{item.title}</p>
            <p className="truncate text-sm text-mb-text-2">{item.artist}</p>
            <RatingInput
                value={rating}
                size={28}
                half={false}
                disabled={busy}
                label={`${item.title} 평점`}
                onChange={onRate}
                className="mt-1"
            />
            <div className="mt-0.5 flex items-center justify-between gap-1">
                <p className="text-sm text-mb-text-2">{rating > 0 ? '평가함' : '눌러서 평가'}</p>
                {rating > 0 && (
                    // 처리 중에도 disabled 대신 aria-disabled. 표지 밖 아래 줄로 분리해 오터치 방지
                    <button
                        type="button"
                        onClick={clear}
                        aria-disabled={busy || undefined}
                        aria-label={`${item.title} 평가 지우기`}
                        className="mb-press relative inline-flex h-8 items-center gap-0.5 rounded px-1.5 text-sm text-mb-text-2 before:absolute before:-inset-y-1.5 before:-inset-x-1 before:content-[''] hover:bg-mb-surface-2 hover:text-mb-text aria-disabled:cursor-not-allowed aria-disabled:opacity-50"
                    >
                        <X className="h-3.5 w-3.5" aria-hidden="true" />
                        지우기
                    </button>
                )}
            </div>
            <ErrorNotice className="mt-1">{error}</ErrorNotice>
        </li>
    )
}
