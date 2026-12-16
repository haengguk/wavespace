import { useState } from 'react'
import { Star } from 'lucide-react'
import { RATING_VALUES } from '../../utils/rating'
import RatingInput from '../ui/RatingInput'
import RollingNumber from '../ui/RollingNumber'
import LandingCover from './LandingCover'
import useRatingStats from './useRatingStats'

// 반 개 단위 열 칸 평점 막대. 내 별점 칸은 검정
function Histogram({ counts, mine }) {
    const max = Math.max(...counts, 1)
    return (
        <div aria-hidden="true">
            <div className="flex h-[132px] items-end gap-1.5 border-b border-mb-border sm:gap-2">
                {counts.map((count, index) => {
                    const value = RATING_VALUES[index]
                    const scale = count === 0 ? 0 : Math.max(count / max, 0.08)
                    return (
                        <span key={value} className="flex h-full flex-1 items-end">
                            <span
                                className={`lv-bar block h-full w-full rounded-t-[4px] ${mine === value ? 'bg-mb-text' : 'bg-[var(--mb-star)]'}`}
                                style={{ transform: `scaleY(${scale})` }}
                            />
                        </span>
                    )
                })}
            </div>
            <div className="mt-2 flex justify-between text-sm tabular-nums text-mb-text-2">
                <span>0.5점</span>
                <span>5점</span>
            </div>
        </div>
    )
}

// 실제 분포 위에 방문자 별점 하나를 더해 평균과 막대가 바로 움직이는 카드(저장 안 함). 흰 바탕 위 회색 면 하나(타일 중첩 없음)
export default function RatingCard({ track, className = '' }) {
    const [mine, setMine] = useState(0)
    const stats = useRatingStats(track, mine)
    return (
        <div className={`mb-tile rounded-[28px] p-6 sm:p-8 ${className}`}>
            <div className="flex items-center gap-3">
                <LandingCover src={track.cover} px={100} className="size-12 shrink-0 rounded-[10px]" />
                <div className="min-w-0 flex-1">
                    <p className="truncate text-base font-bold text-mb-text">{track.title}</p>
                    <p className="truncate text-sm text-mb-text-2">{track.artist}</p>
                </div>
                {/* 평가가 없는 곡이 0점으로 보이지 않도록 숨김. 별을 누르면 나타남 */}
                {stats.hasAverage && (
                    <p className="flex shrink-0 items-center gap-1 text-display-sm font-extrabold leading-none tracking-[-0.02em] text-mb-text">
                        <Star aria-hidden="true" className="size-6 fill-[var(--mb-star)] text-[var(--mb-star)]" />
                        <RollingNumber value={stats.averageText} />
                    </p>
                )}
            </div>
            {/* 빈 별 다섯 개가 평균과 어긋난 0점처럼 보이지 않도록, 눌러 보는 자리라는 것을 글로 */}
            <p className="mt-6 text-sm font-semibold text-mb-text-2">
                {mine ? `내 별점 ${mine}점 · 저장되지 않습니다` : '별을 눌러 매겨 보세요. 저장되지 않습니다.'}
            </p>
            <div className="mt-2 flex flex-wrap items-end justify-between gap-x-6 gap-y-3">
                <RatingInput value={mine} onChange={setMine} size={34} label={`${track.title} 별점`} />
                <p className="pb-2 text-sm text-mb-text-2">
                    {stats.total === 0 ? '아직 평가가 없습니다' : `평가 ${stats.total}개${mine ? ' · 내 별점 포함' : ''}`}
                </p>
            </div>
            <div className="mt-5">
                <Histogram counts={stats.counts} mine={mine} />
            </div>
            <p className="sr-only" aria-live="polite">
                {stats.hasAverage ? `평균 ${stats.averageText}점, 평가 ${stats.total}개` : '아직 평가가 없습니다'}
            </p>
        </div>
    )
}
