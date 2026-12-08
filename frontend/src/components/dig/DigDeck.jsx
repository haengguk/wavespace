import { useEffect } from 'react'
import DigCard from './DigCard'

const VISIBLE = 3
const LEAVE_MS = 260

const cardKey = (card) => String(card.song.itunesTrackId)

// 앞 카드와 뒤 카드 두 장을 같은 칸에 겹쳐 둠. 같은 곡은 같은 노드로 남아 앞으로 올라올 때 이어서 움직임.
// 재생 줄이 없는 뒤 카드도 칸 높이만큼 늘여 앞 카드 아래로 비치게 함
export default function DigDeck({ cards, index, leaving, onLeft, progress }) {
    const visible = cards.slice(index, index + VISIBLE)

    // 동작 줄이기에서는 퇴장 애니메이션이 없어 시간으로 정리
    useEffect(() => {
        if (!leaving) return undefined
        const timer = window.setTimeout(onLeft, LEAVE_MS)
        return () => window.clearTimeout(timer)
    }, [leaving, onLeft])

    return (
        <div className="relative grid pb-4 [--dig-stack:8px] [grid-template-areas:'deck'] md:pb-6 md:[--dig-stack:12px]">
            {visible.map((card, depth) => {
                const front = depth === 0
                return (
                    <div
                        key={cardKey(card)}
                        className="mb-dig-card min-w-0 [grid-area:deck]"
                        style={{ transform: front ? 'none' : `translateY(calc(var(--dig-stack) * ${depth})) scale(${1 - 0.05 * depth})`, zIndex: VISIBLE - depth }}
                        inert={!front}
                        aria-hidden={front ? undefined : true}
                    >
                        <DigCard card={card} front={front} progress={front ? progress : ''} />
                    </div>
                )
            })}
            {leaving && (
                <div
                    key={`leaving-${leaving.key}`}
                    data-dir={leaving.dir}
                    className="mb-dig-leave min-w-0 [grid-area:deck]"
                    style={{ zIndex: VISIBLE + 1 }}
                    inert
                    aria-hidden="true"
                    onAnimationEnd={onLeft}
                >
                    <DigCard card={leaving.card} />
                </div>
            )}
        </div>
    )
}
