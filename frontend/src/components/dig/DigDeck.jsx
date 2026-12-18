import { useEffect, useRef } from 'react'
import useSwipe, { leaveStyle, leaveTimeout, stackTransform } from '../../hooks/useSwipe'
import DigCard from './DigCard'
import useSwipeHint from './useSwipeHint'

const VISIBLE = 3

const cardKey = (card) => String(card.song.itunesTrackId)

// 끄는 방향 표시. 배지는 카드가 비켜 가는 반대쪽 위. 랜딩의 카드 더미와 같은 알약
const STAMPS = {
    right: { label: '담기', className: 'left-4 bg-mb-accent text-mb-accent-ink' },
    left: { label: '넘기기', className: 'right-4 bg-mb-surface text-mb-text ring-1 ring-inset ring-black/15' },
}

// 평소 불투명도 0. 끄는 동안은 useSwipe가 쓰고, 떠나는 카드에서는 고른 쪽만 index.css가 100%로
function SwipeStamp({ dir }) {
    const stamp = STAMPS[dir]
    return (
        <span
            aria-hidden="true"
            data-stamp={dir}
            className={`mb-dig-stamp pointer-events-none absolute top-4 rounded-full px-3.5 py-1 text-body font-bold ${stamp.className}`}
        >
            {stamp.label}
        </span>
    )
}

// 카드 한 장의 자리. 뒤 → 앞 → 떠남까지 같은 노드라 커버를 다시 그리지 않고 이어서 움직임
function DeckCard({ card, depth, leave = null, zIndex, swipe, onLeft, picked, weekly }) {
    const front = !leave && depth === 0
    const behind = !leave && depth > 0

    // 동작 줄이기에서는 퇴장 애니메이션이 없어 시간으로 정리
    useEffect(() => {
        if (!leave) return undefined
        const timer = window.setTimeout(() => onLeft(leave), leaveTimeout(leave.from))
        return () => window.clearTimeout(timer)
    }, [leave, onLeft])

    return (
        <div
            className={`mb-dig-card relative min-w-0 touch-pan-y [grid-area:deck] ${leave ? 'mb-dig-leave' : ''}`}
            data-front={front || undefined}
            data-depth={behind ? depth : undefined}
            data-dir={leave?.dir}
            style={{
                zIndex,
                ...(behind ? { transform: stackTransform(depth) } : {}),
                ...(leave ? leaveStyle(leave.from) : {}),
            }}
            inert={!front}
            aria-hidden={front ? undefined : true}
            // 안쪽 재생 단추 등의 애니메이션 끝도 올라오므로 카드 자신의 퇴장만
            onAnimationEnd={leave ? (event) => { if (event.target === event.currentTarget) onLeft(leave) } : undefined}
            {...(front ? swipe : {})}
        >
            <DigCard card={card} depth={leave ? 0 : depth} leaving={Boolean(leave)} picked={picked} weekly={weekly} />
            {!behind && (
                <>
                    <SwipeStamp dir="right" />
                    <SwipeStamp dir="left" />
                </>
            )}
        </div>
    )
}

// 앞 카드와 뒤 카드 두 장, 떠나는 카드들을 같은 칸에 겹쳐 둠. 재생 줄이 없는 뒤 카드도 칸 높이만큼 늘여 앞 카드 아래로 비치게 함.
// leaving은 { card, dir, position, from } 목록. position은 묶음에서의 순서로, 먼저 떠난 카드일수록 위에 겹침
export default function DigDeck({ cards, index, leaving, onLeft, onSwipe, picked = false, weekly = false }) {
    const deckRef = useRef(null)
    const front = cards[index]
    const swipe = useSwipe(deckRef, { onSwipe, cardKey: front ? cardKey(front) : null })
    useSwipeHint(deckRef)
    const stack = [
        ...leaving.map((leave) => ({ card: leave.card, position: leave.position, leave })),
        ...cards.slice(index, index + VISIBLE).map((card, depth) => ({ card, position: index + depth, depth })),
    ]

    return (
        <div ref={deckRef} className="mb-dig-deck relative grid pb-4 [--dig-stack:8px] [grid-template-areas:'deck'] md:pb-6 md:[--dig-stack:12px]">
            {stack.map(({ card, position, depth, leave }) => (
                <DeckCard
                    key={cardKey(card)}
                    card={card}
                    depth={depth}
                    leave={leave}
                    zIndex={cards.length - position}
                    swipe={swipe}
                    onLeft={onLeft}
                    picked={picked}
                    weekly={weekly}
                />
            ))}
        </div>
    )
}
