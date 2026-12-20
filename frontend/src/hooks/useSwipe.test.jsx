import { useRef } from 'react'
import { fireEvent, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import useSwipe, {
    dragAxis,
    labelOpacity,
    leaveMotion,
    releaseVelocity,
    stackTransform,
    swipeDirection,
    swipeRotation,
    swipeThreshold,
} from './useSwipe'

function Harness({ onSwipe, onInnerClick = () => {}, cardKey = 'a' }) {
    const rootRef = useRef(null)
    const handlers = useSwipe(rootRef, { onSwipe, cardKey })
    return (
        <div ref={rootRef} data-testid="root">
            <div data-testid="card" {...handlers}>
                <p onClick={onInnerClick}>카드 본문</p>
                <button type="button">재생</button>
                <span data-stamp="right">담기</span>
                <span data-stamp="left">넘기기</span>
            </div>
            <div data-testid="back" data-depth="1" style={{ transform: stackTransform(1) }} />
        </div>
    )
}

const setup = (onSwipe = vi.fn(() => true), props = {}) => {
    const { rerender } = render(<Harness onSwipe={onSwipe} {...props} />)
    const card = screen.getByTestId('card')
    card.getBoundingClientRect = () => ({ width: 360, height: 500, top: 0, left: 0, right: 360, bottom: 500, x: 0, y: 0 })
    return {
        card,
        root: screen.getByTestId('root'),
        back: screen.getByTestId('back'),
        onSwipe,
        changeCard: (cardKey) => rerender(<Harness onSwipe={onSwipe} {...props} cardKey={cardKey} />),
    }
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

    it('회전은 ±12도까지, 라벨은 진행률 0.15부터 나타남', () => {
        expect(swipeRotation(100)).toBeCloseTo(7)
        expect(swipeRotation(500)).toBe(12)
        expect(swipeRotation(-500)).toBe(-12)
        expect(labelOpacity(0.15)).toBe(0)
        expect(labelOpacity(0.575)).toBeCloseTo(0.5)
        expect(labelOpacity(1)).toBe(1)
    })
})

describe('퇴장 시간과 곡선', () => {
    // 첫 조절점의 기울기가 출발 속도, 시간은 남은 거리(카드 폭의 140% - 끈 거리) 기준
    const startSpeed = ({ x, width }, { duration, easing }) => {
        const [x1, y1] = easing.match(/[\d.]+/g).map(Number)
        return ((y1 / x1) * (width * 1.4 - Math.abs(x))) / (duration / 1000)
    }

    it('놓은 속도로 남은 거리를 가는 시간이 범위 안이면 그 속도 그대로 일정하게 감', () => {
        const release = { x: 130, velocity: 1800, width: 360 }
        const motion = leaveMotion(release)
        expect(motion.duration).toBe(Math.round(((360 * 1.4 - 130) / 1800) * 1000))
        expect(startSpeed(release, motion)).toBeCloseTo(1800, -2)
    })

    it('시간은 160~260ms로 제한하고, 조금 느리게 놓아도 출발 속도는 손가락과 같음', () => {
        const release = { x: -130, velocity: -1200, width: 360 }
        const motion = leaveMotion(release)
        expect(motion.duration).toBe(260)
        expect(startSpeed(release, motion)).toBeCloseTo(1200, -2)
        expect(leaveMotion({ x: 130, velocity: 9000, width: 360 }).duration).toBe(160)
    })

    it('멈췄다 놓거나 되돌아오며 놓아도 평균의 0.7배로 출발해 멈칫하지 않고, 세게 튕겨도 1.3배를 넘지 않음', () => {
        const average = (release, motion) => (release.width * 1.4 - Math.abs(release.x)) / (motion.duration / 1000)
        for (const velocity of [0, -500]) {
            const release = { x: 130, velocity, width: 360 }
            const motion = leaveMotion(release)
            expect(startSpeed(release, motion) / average(release, motion)).toBeCloseTo(0.7, 2)
        }
        const flick = { x: 60, velocity: 9000, width: 360 }
        expect(startSpeed(flick, leaveMotion(flick)) / average(flick, leaveMotion(flick))).toBeCloseTo(1.3, 2)
    })

    it('카드 폭을 모르면 가장 긴 시간과 일정한 속도', () => {
        expect(leaveMotion({ x: 130, velocity: 1200, width: 0 })).toEqual({ duration: 260, easing: 'cubic-bezier(0.333, 0.333, 0.667, 0.667)' })
    })
})

describe('useSwipe', () => {
    afterEach(() => {
        vi.useRealTimers()
    })

    it('끄는 동안 위치·회전·라벨을 해당 요소에만 쓰고, 임계 거리를 넘겨 놓으면 그 방향으로 넘김', async () => {
        const { card, root, back, onSwipe } = setup()
        const save = screen.getByText('담기')
        const skip = screen.getByText('넘기기')

        fireEvent.pointerDown(card, { pointerId: 1, clientX: 100, clientY: 100, button: 0, pointerType: 'touch' })
        // 방향을 정하느라 움직인 8px을 빼고 따라가 잡는 순간 건너뛰지 않음
        fireEvent.pointerMove(card, { pointerId: 1, clientX: 109, clientY: 101 })
        await nextFrame()
        expect(card.style.transform).toBe(`translateX(1px) rotate(${swipeRotation(1)}deg)`)
        fireEvent.pointerMove(card, { pointerId: 1, clientX: 160, clientY: 103 })
        await nextFrame()

        expect(root).toHaveAttribute('data-dragging')
        expect(card.style.transform).toBe(`translateX(52px) rotate(${swipeRotation(52)}deg)`)
        expect(back.style.transform).toBe(stackTransform(1 - 52 / 100))
        expect(Number(save.style.opacity)).toBeCloseTo(labelOpacity(52 / 100))
        expect(skip.style.opacity).toBe('0')
        // 묶음에 변수를 쓰면 카드 세 장을 프레임마다 다시 계산
        expect(root.getAttribute('style')).toBeNull()

        fireEvent.pointerMove(card, { pointerId: 1, clientX: 250, clientY: 104 })
        fireEvent.pointerUp(card, { pointerId: 1, clientX: 250, clientY: 104 })

        expect(onSwipe).toHaveBeenCalledWith('right', {
            x: 142,
            rotate: swipeRotation(142),
            velocity: expect.any(Number),
            duration: expect.any(Number),
            easing: expect.stringMatching(/^cubic-bezier\(/),
        })
        expect(root).not.toHaveAttribute('data-dragging')
        expect(card.style.transform).toBe('')
        expect(save.style.opacity).toBe('')
        expect(back.style.transform).toBe(stackTransform(1))
    })

    it('끄는 사이 앞 카드가 바뀌면 끌기를 그만두고, 다음 끌기를 막지 않음', async () => {
        const { card, root, onSwipe, changeCard } = setup()
        fireEvent.pointerDown(card, { pointerId: 1, clientX: 100, clientY: 100, button: 0 })
        fireEvent.pointerMove(card, { pointerId: 1, clientX: 160, clientY: 100 })
        await nextFrame()

        changeCard('b')
        expect(root).not.toHaveAttribute('data-dragging')
        expect(card.style.transform).toBe('')

        fireEvent.pointerDown(card, { pointerId: 2, clientX: 100, clientY: 100, button: 0 })
        fireEvent.pointerMove(card, { pointerId: 2, clientX: 250, clientY: 100 })
        fireEvent.pointerUp(card, { pointerId: 2, clientX: 250, clientY: 100 })
        expect(onSwipe).toHaveBeenCalledOnce()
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

        // 마지막 이동 뒤 놓기까지의 시간도 속도에 들어감
        expect(onSwipe).toHaveBeenCalledWith('left', expect.objectContaining({ x: -32, velocity: -800 }))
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
