import { useEffect, useRef } from 'react'
import { Star, X } from 'lucide-react'
import { formatRating } from '../../utils/rating'
import { CoverArt, ErrorNotice, PlayButton, RatingInput } from '../ui'

// item: { trackId, title, artist, imageUrl }, entry: { reviewId, rating } | undefined, preview: useSongPreview 결과(미리듣기가 없는 곡은 null)
export default function OnboardingRateCard({ item, entry, preview, starSize = 28, busy, error, onRate, onClear, onOpenReview }) {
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
            {/* 평가하면 표지에 금빛 고리와 오른쪽 위 점수 알약이 톡 나타남 */}
            <div className="group relative">
                <button
                    ref={coverButtonRef}
                    type="button"
                    onClick={onOpenReview}
                    aria-label={`${item.title} 평가 남기기`}
                    className={`block w-full rounded-lg transition-shadow duration-300 ${rating > 0 ? 'ring-2 ring-mb-star ring-offset-2 ring-offset-mb-bg' : ''}`}
                >
                    <CoverArt src={cover} alt="" className="w-full !rounded-lg" />
                </button>
                {rating > 0 && (
                    <span
                        key={rating}
                        aria-hidden="true"
                        className="mb-pop pointer-events-none absolute right-2 top-2 inline-flex items-center gap-1 rounded-full bg-mb-star px-2 py-0.5 text-sm font-bold tabular-nums text-mb-text shadow-[0_2px_8px_rgba(17,17,17,0.18)]"
                    >
                        <Star className="h-3.5 w-3.5 fill-current" aria-hidden="true" />
                        {formatRating(rating)}
                    </span>
                )}
                {/* 평가 창을 여는 커버 단추와 겹쳐 넣지 않고 형제로. 마우스는 커버에 올리거나 초점·재생 중일 때, 터치 기기는 늘 보임 */}
                {preview && (
                    <span className={`absolute bottom-2 right-2 rounded-full bg-mb-surface transition-opacity duration-150 group-hover:opacity-100 has-[:focus-visible]:opacity-100 ${preview.playing ? '' : '[@media(hover:hover)_and_(pointer:fine)]:opacity-0'}`}>
                        <PlayButton
                            playing={preview.playing}
                            loaded={preview.loaded}
                            onClick={preview.toggle}
                            aria-label={preview.playing ? `${item.title} 미리듣기 일시정지` : `${item.title} 미리듣기`}
                            className="shadow-sm ring-1 ring-black/10"
                        />
                    </span>
                )}
            </div>
            <p className="mt-2 truncate text-title font-semibold text-mb-text">{item.title}</p>
            <p className="truncate text-sm text-mb-text-2">{item.artist}</p>
            <RatingInput
                value={rating}
                size={starSize}
                half={false}
                disabled={busy}
                label={`${item.title} 별점`}
                onChange={onRate}
                className="mt-1"
            />
            {/* 별이 상태를 보여 주므로 안내 글자 없이 지우기만. 줄 높이는 비워 둬 카드 높이가 흔들리지 않게 */}
            <div className="mt-0.5 flex h-8 items-center">
                {rating > 0 && (
                    // 처리 중에도 disabled 대신 aria-disabled. 표지 밖 아래 줄로 분리해 오터치 방지
                    <button
                        type="button"
                        onClick={clear}
                        aria-disabled={busy || undefined}
                        aria-label={`${item.title} 평가 지우기`}
                        className="mb-press relative -ml-1.5 inline-flex h-8 items-center gap-0.5 rounded px-1.5 text-sm text-mb-text-2 before:absolute before:-inset-y-1.5 before:-inset-x-1 before:content-[''] hover:bg-mb-surface-2 hover:text-mb-text aria-disabled:cursor-not-allowed aria-disabled:opacity-50"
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
