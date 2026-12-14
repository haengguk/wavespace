import { Star } from 'lucide-react'
import LandingCover from './LandingCover'
import { formatAverage, subjectLine } from './landingData'

function Rating({ track }) {
    const average = formatAverage(track.averageRating)
    if (!average) return null
    return (
        <span className="inline-flex shrink-0 items-center gap-1 text-sm font-semibold tabular-nums text-mb-text-2">
            <Star aria-hidden="true" className="size-3.5 fill-[var(--mb-star)] text-[var(--mb-star)]" />
            {average}
            <span className="font-medium">· {track.ratingCount}명</span>
        </span>
    )
}

// 같은 커버 다섯 장이 부채꼴과 순위 목록 사이를 옮겨 감. 번호는 예시 리스트 안 순서, 평균은 실제 순위 응답 값
export default function ListMorph({ tracks, view }) {
    const top = tracks.slice(0, 5)
    const middle = Math.floor(top.length / 2)

    return (
        <div className="lv-morph mx-auto w-full max-w-[420px]" data-view={view}>
            {top.map((track, index) => {
                const k = index - middle
                return (
                    <div key={track.id}>
                        <LandingCover
                            src={track.cover}
                            px={300}
                            className="lv-morph-cover absolute rounded-[12px] shadow-[0_18px_32px_-20px_rgba(0,0,0,0.5)]"
                            style={{ '--k': k, '--ak': Math.abs(k), '--row': index, zIndex: view === 'fan' ? 10 - Math.abs(k) : 10 }}
                        />
                        <div className="lv-morph-row flex items-center gap-3" style={{ '--row': index }} aria-hidden={view !== 'list'}>
                            <span className="w-6 shrink-0 text-lead font-extrabold tabular-nums text-mb-text">{index + 1}</span>
                            {/* 커버가 옮겨 와 앉는 자리 */}
                            <span aria-hidden="true" className="w-[66px] shrink-0" />
                            <div className="min-w-0 flex-1">
                                <p className="truncate text-base font-bold text-mb-text">{track.title}</p>
                                <p className="truncate text-sm text-mb-text-2">{track.artist}</p>
                            </div>
                            <Rating track={track} />
                        </div>
                    </div>
                )
            })}
            {view === 'fan' && (
                <ol className="sr-only">
                    {top.map((track) => <li key={track.id}>{subjectLine(track)}</li>)}
                </ol>
            )}
        </div>
    )
}
