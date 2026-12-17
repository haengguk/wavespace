import { useCallback, useEffect, useRef, useState } from 'react'
import useSwipe, { leaveTimeout } from '../../hooks/useSwipe'

export const VISIBLE = 3

// 카드 판단 상태. 담기(right)·넘기기(left)·되돌리기·처음부터와 떠나는 카드, 끌기·방향키 처리
export default function useDigDeck(cards) {
    const [state, setState] = useState({ index: 0, saved: [], history: [], returning: null })
    const [leaving, setLeaving] = useState(null)
    const deckRef = useRef(null)
    const { index, saved, history, returning } = state
    const done = cards.length > 0 && index >= cards.length

    // 떠나는 카드가 아직 남아 있어도 다음 판단을 막지 않음(빠르게 연달아 눌러도 입력이 씹히지 않게 앞 퇴장 카드를 교체)
    const decide = useCallback((dir, from = null) => {
        const card = cards[index]
        if (!card) return false
        setLeaving({ key: `${card.id}-${index}`, card, dir, from })
        setState((current) => ({
            index: current.index + 1,
            saved: dir === 'right' ? [...current.saved, card] : current.saved,
            history: [...current.history, dir],
            returning: null,
        }))
        return true
    }, [cards, index])

    const undo = () => {
        if (history.length === 0) return
        const dir = history[history.length - 1]
        setLeaving(null)
        setState((current) => ({
            index: current.index - 1,
            saved: dir === 'right' ? current.saved.slice(0, -1) : current.saved,
            history: current.history.slice(0, -1),
            returning: dir,
        }))
    }

    const restart = () => {
        setLeaving(null)
        setState({ index: 0, saved: [], history: [], returning: null })
    }

    const swipe = useSwipe(deckRef, { onSwipe: (dir, from) => decide(dir, from), disabled: done, cardKey: cards[index]?.id })

    // 움직임 줄이기에서는 퇴장 애니메이션이 없어 시간으로 정리
    useEffect(() => {
        if (!leaving) return undefined
        const timer = window.setTimeout(() => setLeaving(null), leaveTimeout(leaving.from))
        return () => window.clearTimeout(timer)
    }, [leaving])

    const onKeyDown = (event) => {
        if (event.target.closest?.('button, a') && event.target !== event.currentTarget) return
        if (event.key === 'ArrowLeft') decide('left')
        else if (event.key === 'ArrowRight') decide('right')
        else if (event.key === 'Backspace') undo()
        else return
        event.preventDefault()
    }

    return {
        cards,
        index,
        saved,
        history,
        returning,
        leaving,
        done,
        front: cards[index] ?? null,
        visible: cards.slice(index, index + VISIBLE),
        decide,
        undo,
        restart,
        swipe,
        deckRef,
        onKeyDown,
    }
}
