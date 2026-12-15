import { useRef } from 'react'
import { fireEvent, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import useSwipe, {
    dragAxis,
    labelOpacity,
    releaseVelocity,
    swipeDirection,
    swipeRotation,
    swipeThreshold,
} from './useSwipe'

function Harness({ onSwipe, onInnerClick = () => {} }) {
    const rootRef = useRef(null)
    const handlers = useSwipe(rootRef, { onSwipe })
    return (
        <div ref={rootRef} data-testid="root">
            <div data-testid="card" {...handlers}>
                <p onClick={onInnerClick}>카드 본문</p>
                <button type="button">재생</button>
            </div>
        </div>
    )
}

const setup = (onSwipe = vi.fn(() => true), props = {}) => {
    render(<Harness onSwipe={onSwipe} {...props} />)
    const card = screen.getByTestId('card')
    card.getBoundingClientRect = () => ({ width: 360, height: 500, top: 0, left: 0, right: 360, bottom: 500, x: 0, y: 0 })
    return { card, root: screen.getByTestId('root'), onSwipe }
}

const nextFrame = () => new Promise((resolve) => { window.requestAnimationFrame(resolve) })

// vmThreads 등 실행 환경과 무관하게 이벤트 시각을 일정하게 고정
function firePointerAt(element, type, init, timeStamp) {
    const event = new Event(type, { bubbles: true, cancelable: true })
    Object.assign(event, init)
    Object.defineProperty(event, 'timeStamp', { value: timeStamp })
    fireEvent(element, event)
}

describe('스와이프 판정', () => {
    it('넘김 임계 거리는 카드 폭의 30%이고 최대 110px', () => {
        expect(swipeThreshold(360)).toBe(108)
        expect(swipeThreshold(500)).toBe(110)
        expect(swipeThreshold(0)).toBe(110)
    })

    it('가로로 8px 넘게 세로보다 많이 움직여야 카드를 끌고, 세로가 먼저면 스크롤로 양보', () => {
        expect(dragAxis(9, 2)).toBe('x')
        expect(dragAxis(-9, 2)).toBe('x')
        expect(dragAxis(5, 0)).toBeNull()
        expect(dragAxis(3, 12)).toBe('y')
        expect(dragAxis(10, 10)).toBe('y')
    })

    it('임계 거리를 넘기거나, 30px 이상 같은 방향으로 초속 600px 넘게 튕기면 넘김', () => {
        expect(swipeDirection(120, 0, 110)).toBe('right')
        expect(swipeDirection(-110, 0, 110)).toBe('left')
        expect(swipeDirection(60, 100, 110)).toBeNull()
        expect(swipeDirection(40, 800, 110)).toBe('right')
        expect(swipeDirection(-40, -800, 110)).toBe('left')
        expect(swipeDirection(20, 900, 110)).toBeNull()
        expect(swipeDirection(40, -800, 110)).toBeNull()
    })

    it('놓기 직전 100ms의 가로 속도로 튕김을 잼', () => {
        expect(releaseVelocity([{ x: 0, t: 0 }, { x: 50, t: 50 }, { x: 100, t: 100 }])).toBe(1000)
        expect(releaseVelocity([{ x: 0, t: 0 }, { x: 10, t: 200 }, { x: 40, t: 250 }])).toBe(600)
        expect(releaseVelocity([{ x: 0, t: 0 }])).toBe(0)
    })

    it('회전은 ±12도까지, 라벨은 진행률 0.25부터 나타남', () => {
        expect(swipeRotation(100)).toBeCloseTo(7)
        expect(swipeRotation(500)).toBe(12)
        expect(swipeRotation(-500)).toBe(-12)
        expect(labelOpacity(0.2)).toBe(0)
        expect(labelOpacity(0.625)).toBeCloseTo(0.5)
        expect(labelOpacity(1)).toBe(1)
    })
})

describe('useSwipe', () => {
    afterEach(() => {
        vi.useRealTimers()
    })

    it('끄는 동안 위치·회전·라벨을 CSS 변수로 쓰고, 임계 거리를 넘겨 놓으면 그 방향으로 넘김', async () => {
        const { card, root, onSwipe } = setup()

        fireEvent.pointerDown(card, { pointerId: 1, clientX: 100, clientY: 100, button: 0, pointerType: 'touch' })
        fireEvent.pointerMove(card, { pointerId: 1, clientX: 112, clientY: 101 })
        fireEvent.pointerMove(card, { pointerId: 1, clientX: 160, clientY: 103 })
        await nextFrame()

        expect(root).toHaveAttribute('data-dragging')
        expect(root.style.getPropertyValue('--drag-x')).toBe('60px')
        expect(Number(root.style.getPropertyValue('--drag-save'))).toBeGreaterThan(0)
        expect(root.style.getPropertyValue('--drag-skip')).toBe('0')

        fireEvent.pointerMove(card, { pointerId: 1, clientX: 250, clientY: 104 })
        fireEvent.pointerUp(card, { pointerId: 1, clientX: 250, clientY: 104 })

        expect(onSwipe).toHaveBeenCalledWith('right', { x: 150, rotate: swipeRotation(150), label: 1 })
        expect(root).not.toHaveAttribute('data-dragging')
        expect(root.style.getPropertyValue('--drag-x')).toBe('')
    })

    it('천천히 끌어 임계 거리에 못 미치면 넘기지 않고 제자리로 돌아감', () => {
        const { card, root, onSwipe } = setup()

        firePointerAt(card, 'pointerdown', { pointerId: 1, clientX: 100, clientY: 100, button: 0 }, 1000)
        firePointerAt(card, 'pointermove', { pointerId: 1, clientX: 160, clientY: 100 }, 1150)
        firePointerAt(card, 'pointerup', { pointerId: 1, clientX: 160, clientY: 100 }, 1350)

        expect(onSwipe).not.toHaveBeenCalled()
        expect(root).toHaveAttribute('data-settling')
        expect(root).not.toHaveAttribute('data-dragging')
    })

    it('빠르게 튕기면 짧게 끌어도 넘김', () => {
        const { card, onSwipe } = setup()

        firePointerAt(card, 'pointerdown', { pointerId: 1, clientX: 100, clientY: 100, button: 0 }, 1000)
        firePointerAt(card, 'pointermove', { pointerId: 1, clientX: 90, clientY: 100 }, 1010)
        firePointerAt(card, 'pointermove', { pointerId: 1, clientX: 60, clientY: 100 }, 1040)
        firePointerAt(card, 'pointerup', { pointerId: 1, clientX: 60, clientY: 100 }, 1050)

        // 짧게 튕기면 라벨이 다 나타나기 전이라 떠나는 카드도 그 불투명도에서 이어 감
        expect(onSwipe).toHaveBeenCalledWith('left', expect.objectContaining({ x: -40, label: labelOpacity(40 / 108) }))
    })

    it('세로로 먼저 움직이면 이후 가로로 멀리 끌어도 카드를 잡지 않음', () => {
        const { card, root, onSwipe } = setup()

        fireEvent.pointerDown(card, { pointerId: 1, clientX: 100, clientY: 100, button: 0 })
        fireEvent.pointerMove(card, { pointerId: 1, clientX: 102, clientY: 115 })
        fireEvent.pointerMove(card, { pointerId: 1, clientX: 300, clientY: 120 })
        fireEvent.pointerUp(card, { pointerId: 1, clientX: 300, clientY: 120 })

        expect(root).not.toHaveAttribute('data-dragging')
        expect(onSwipe).not.toHaveBeenCalled()
    })

    it('카드 안 버튼에서 시작한 끌기는 가로채지 않음', () => {
        const { card, onSwipe } = setup()
        const button = screen.getByRole('button', { name: '재생' })

        fireEvent.pointerDown(button, { pointerId: 1, clientX: 100, clientY: 100, button: 0 })
        fireEvent.pointerMove(card, { pointerId: 1, clientX: 300, clientY: 100 })
        fireEvent.pointerUp(card, { pointerId: 1, clientX: 300, clientY: 100 })

        expect(onSwipe).not.toHaveBeenCalled()
    })

    it('넘김을 받아들이지 않으면 제자리로 돌아가고, 끌기 직후의 클릭은 막음', () => {
        const onInnerClick = vi.fn()
        const { card, root, onSwipe } = setup(vi.fn(() => false), { onInnerClick })

        fireEvent.pointerDown(card, { pointerId: 1, clientX: 100, clientY: 100, button: 0 })
        fireEvent.pointerMove(card, { pointerId: 1, clientX: 250, clientY: 100 })
        fireEvent.pointerUp(card, { pointerId: 1, clientX: 250, clientY: 100 })
        fireEvent.click(screen.getByText('카드 본문'))

        expect(onSwipe).toHaveBeenCalledWith('right', expect.anything())
        expect(root).toHaveAttribute('data-settling')
        expect(onInnerClick).not.toHaveBeenCalled()
    })
})
