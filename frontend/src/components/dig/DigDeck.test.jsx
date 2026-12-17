import { fireEvent, render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { PlayerContext } from '../../context/playerState'
import DigDeck from './DigDeck'

const cards = Array.from({ length: 6 }, (_, index) => ({
    source: 'CHART',
    previewUrl: `https://example.test/${index}.m4a`,
    song: { itunesTrackId: index, title: `곡 ${index}`, artist: '가수', imageUrl: `https://example.test/${index}/100x100bb.jpg` },
}))

const playing = (id, current) => ({
    current: { id: String(id) },
    playing: true,
    error: '',
    play: vi.fn(),
    toggle: vi.fn(),
    seek: vi.fn(),
    isCurrent: (other) => other === String(id),
    subscribeProgress: () => () => {},
    getProgress: () => progressOf(id, current),
})
// useSyncExternalStore는 같은 값이면 같은 객체를 요구
const progressCache = new Map()
const progressOf = (id, current) => {
    const key = `${id}:${current}`
    if (!progressCache.has(key)) progressCache.set(key, { id: String(id), current, duration: 30 })
    return progressCache.get(key)
}

const leave = (position, dir = 'right', from) => ({ card: cards[position], dir, position, from })
// React는 jsdom에서 접두어 붙은 이름으로 듣기도 하므로 두 이름을 모두 보냄
const endAnimation = (node) => ['animationend', 'webkitAnimationEnd'].forEach((type) => fireEvent(node, new Event(type, { bubbles: true })))
const FROM = { x: 130, rotate: 9.1, velocity: 1200, duration: 240, easing: 'cubic-bezier(0.333, 0.28, 0.667, 0.613)' }

const setup = (props, player) => {
    const onLeft = vi.fn()
    const ui = (nextProps, nextPlayer) => (
        <MemoryRouter>
            <PlayerContext.Provider value={nextPlayer}>
                <DigDeck cards={cards} onLeft={onLeft} onSwipe={() => true} {...nextProps} />
            </PlayerContext.Provider>
        </MemoryRouter>
    )
    const { container, rerender } = render(ui(props, player))
    return {
        container,
        onLeft,
        show: (nextProps, nextPlayer) => rerender(ui(nextProps, nextPlayer)),
        wrapper: (index) => screen.getByText(`곡 ${index}`).closest('.mb-dig-card'),
    }
}

describe('DigDeck', () => {
    afterEach(() => {
        vi.useRealTimers()
    })

    it('앞 카드가 떠날 때 같은 노드로 남아 커버와 재생 줄을 유지하고, 조작은 막음', () => {
        const { show, wrapper } = setup({ index: 0, leaving: [] }, playing(0, 12))
        const node = wrapper(0)
        const cover = node.querySelector('img')

        show({ index: 1, leaving: [leave(0, 'right', FROM)] }, playing(1, 0))

        expect(wrapper(0)).toBe(node)
        expect(node.querySelector('img')).toBe(cover)
        expect(node).toHaveClass('mb-dig-leave')
        expect(node).toHaveAttribute('data-dir', 'right')
        expect(node).toHaveAttribute('inert')
        expect(node).not.toHaveAttribute('data-front')
        expect(node.style.getPropertyValue('--leave-x')).toBe('130px')
        expect(node.style.getPropertyValue('--leave-ms')).toBe('240ms')
        expect(node.querySelector('input[type="range"]')).not.toBeNull()
        expect(wrapper(1)).toHaveAttribute('data-front')
    })

    it('다음 곡이 재생돼도 떠나는 카드의 시간과 단추는 놓는 순간 그대로', () => {
        const { show, wrapper } = setup({ index: 0, leaving: [] }, playing(0, 12))
        expect(wrapper(0)).toHaveTextContent('0:12 / 0:30')

        show({ index: 1, leaving: [leave(0)] }, playing(1, 3))

        expect(wrapper(0)).toHaveTextContent('0:12 / 0:30')
        expect(wrapper(0).querySelector('button')).toHaveAttribute('aria-label', '곡 0 일시정지')
        expect(wrapper(1)).toHaveTextContent('0:03 / 0:30')
    })

    it('단추·키로 넘긴 퇴장은 시간과 곡선을 정하지 않아 기본 퇴장 그대로', () => {
        const { wrapper } = setup({ index: 1, leaving: [leave(0)] }, playing(1, 0))
        expect(wrapper(0).style.getPropertyValue('--leave-ms')).toBe('')
    })

    it('연달아 넘기면 앞서 떠나던 카드도 남아 먼저 떠난 카드가 위에 겹치고, 저마다의 시간에 치움', () => {
        vi.useFakeTimers()
        const first = leave(0, 'right', FROM)
        const second = leave(1, 'left')
        const { show, wrapper, onLeft } = setup({ index: 1, leaving: [first] }, playing(1, 0))
        vi.advanceTimersByTime(100)
        show({ index: 2, leaving: [first, second] }, playing(2, 0))

        expect(Number(wrapper(0).style.zIndex)).toBeGreaterThan(Number(wrapper(1).style.zIndex))
        expect(Number(wrapper(1).style.zIndex)).toBeGreaterThan(Number(wrapper(2).style.zIndex))

        vi.advanceTimersByTime(200)
        expect(onLeft).toHaveBeenCalledExactlyOnceWith(first)
        vi.advanceTimersByTime(60)
        expect(onLeft).toHaveBeenLastCalledWith(second)
    })

    it('카드 안쪽 애니메이션이 끝나도 치우지 않고, 카드 자신의 퇴장이 끝나면 치움', () => {
        const entry = leave(0)
        const { wrapper, onLeft } = setup({ index: 1, leaving: [entry] }, playing(1, 0))

        endAnimation(wrapper(0).querySelector('button'))
        expect(onLeft).not.toHaveBeenCalled()
        endAnimation(wrapper(0))
        expect(onLeft).toHaveBeenCalledWith(entry)
    })

    it('떠나던 카드를 되돌리면 같은 노드가 앞 카드로 돌아오고 한 장만 남음', () => {
        const { container, show, wrapper } = setup({ index: 1, leaving: [leave(0)] }, playing(1, 0))
        const node = wrapper(0)
        show({ index: 0, leaving: [] }, playing(0, 0))

        expect(wrapper(0)).toBe(node)
        expect(node).toHaveAttribute('data-front')
        expect(node).not.toHaveClass('mb-dig-leave')
        expect(node).not.toHaveAttribute('inert')
        expect(container.querySelectorAll('.mb-dig-card')).toHaveLength(3)
    })

    it('바로 다음 카드의 커버까지 먼저 받고, 세 번째 카드만 그림자를 뺌', () => {
        const { wrapper } = setup({ index: 0, leaving: [] }, playing(0, 0))
        const covers = [0, 1, 2].map((index) => wrapper(index).querySelector('img'))
        expect(covers.map((img) => img.getAttribute('loading'))).toEqual(['eager', 'eager', 'lazy'])
        expect(covers.map((img) => img.classList.contains('shadow-none'))).toEqual([false, false, true])
    })
})
