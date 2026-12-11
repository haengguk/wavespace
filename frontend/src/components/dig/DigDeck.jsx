import { useEffect, useRef } from 'react'
import useSwipe from '../../hooks/useSwipe'
import DigCard from './DigCard'

const VISIBLE = 3
const LEAVE_MS = 260

const cardKey = (card) => String(card.song.itunesTrackId)

// 뒤 카드는 앞 카드를 끈 만큼(--drag-p) 한 칸 앞자리로 다가옴
const stackTransform = (depth) => (
    `translateY(calc(var(--dig-stack) * (${depth} - var(--drag-p, 0)))) scale(calc(1 - 0.05 * (${depth} - var(--drag-p, 0))))`
)

// 끄는 방향 표시. 초록·빨강 대신 담기는 코발트, 넘기기는 먹색 테두리. 배지는 카드가 비켜 가는 반대쪽 위
const STAMPS = {
    right: {
        label: '담기',
        ring: 'border-mb-accent',
        badge: 'left-3 border-mb-accent text-mb-accent-text sm:left-5',
        opacity: 'var(--drag-save, 0)',
    },
    left: {
        label: '넘기기',
        ring: 'border-mb-input-border',
        badge: 'right-3 border-mb-input-border text-mb-text-2 sm:right-5',
        opacity: 'var(--drag-skip, 0)',
    },
}

// leaving이면 떠나는 카드의 표시. 스와이프로 놓았으면 놓는 순간의 불투명도(--leave-label), 버튼·키면 1
function SwipeStamp({ dir, leaving = false }) {
    const stamp = STAMPS[dir]
    return (
        <div
            className="mb-dig-stamp pointer-events-none absolute inset-0"
            style={{ opacity: leaving ? 'var(--leave-label, 1)' : stamp.opacity }}
            aria-hidden="true"
        >
            <div className={`absolute inset-0 rounded-[18px] border-2 ${stamp.ring}`} />
            <span className={`absolute top-3 rounded-md border-2 bg-mb-surface px-2.5 py-0.5 text-title font-bold sm:top-5 ${stamp.badge}`}>
                {stamp.label}
            </span>
        </div>
    )
}

// 앞 카드와 뒤 카드 두 장을 같은 칸에 겹쳐 둠. 같은 곡은 같은 노드로 남아 앞으로 올라올 때 이어서 움직임.
// 재생 줄이 없는 뒤 카드도 칸 높이만큼 늘여 앞 카드 아래로 비치게 함
export default function DigDeck({ cards, index, leaving, onLeft, onSwipe, progress, picked = false, weekly = false }) {
    const deckRef = useRef(null)
    const swipe = useSwipe(deckRef, { onSwipe })
    const visible = cards.slice(index, index + VISIBLE)

    // 동작 줄이기에서는 퇴장 애니메이션이 없어 시간으로 정리
    useEffect(() => {
        if (!leaving) return undefined
        const timer = window.setTimeout(onLeft, LEAVE_MS)
        return () => window.clearTimeout(timer)
    }, [leaving, onLeft])

    return (
        <div ref={deckRef} className="mb-dig-deck relative grid pb-4 [--dig-stack:8px] [grid-template-areas:'deck'] md:pb-6 md:[--dig-stack:12px]">
            {visible.map((card, depth) => {
                const front = depth === 0
                return (
                    <div
                        key={cardKey(card)}
                        className="mb-dig-card relative min-w-0 touch-pan-y [grid-area:deck]"
                        data-front={front || undefined}
                        style={front ? { zIndex: VISIBLE } : { transform: stackTransform(depth), zIndex: VISIBLE - depth }}
                        inert={!front}
                        aria-hidden={front ? undefined : true}
                        {...(front ? swipe : {})}
                    >
                        <DigCard card={card} front={front} progress={front ? progress : ''} picked={picked} weekly={weekly} />
                        {front && (
                            <>
                                <SwipeStamp dir="right" />
                                <SwipeStamp dir="left" />
                            </>
                        )}
                    </div>
                )
            })}
            {leaving && (
                <div
                    key={`leaving-${leaving.key}`}
                    data-dir={leaving.dir}
                    className="mb-dig-leave relative min-w-0 [grid-area:deck]"
                    style={{
                        zIndex: VISIBLE + 1,
                        '--leave-x': `${leaving.from?.x ?? 0}px`,
                        '--leave-r': `${leaving.from?.rotate ?? 0}deg`,
                        '--leave-label': leaving.from?.label ?? 1,
                    }}
                    inert
                    aria-hidden="true"
                    onAnimationEnd={onLeft}
                >
                    <DigCard card={leaving.card} picked={picked} weekly={weekly} />
                    {STAMPS[leaving.dir] && <SwipeStamp dir={leaving.dir} leaving />}
                </div>
            )}
        </div>
    )
}
