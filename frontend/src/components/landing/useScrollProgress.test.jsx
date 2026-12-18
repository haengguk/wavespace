import { useRef } from 'react'
import { act, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { setMediaMatches, setReducedMotion } from '../../test/browserMocks'
import useScrollProgress from './useScrollProgress'

const PHONE_QUERY = '(max-width: 767px)'

function Stage({ options }) {
    const ref = useRef(null)
    useScrollProgress(ref, options)
    return <div ref={ref} data-testid="stage" />
}

const progress = () => Number(screen.getByTestId('stage').style.getPropertyValue('--p'))

// 문서 위에서 top만큼 내려간 요소. 화면 안 위치는 스크롤에 따라 달라짐
const place = (top) => {
    vi.spyOn(HTMLElement.prototype, 'offsetTop', 'get').mockReturnValue(top)
    vi.spyOn(HTMLElement.prototype, 'offsetParent', 'get').mockReturnValue(null)
    vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockImplementation(() => ({ top: top - window.scrollY }))
}

const resize = (width, height) => {
    window.innerWidth = width
    window.innerHeight = height
}

const fire = (type) => act(async () => {
    window.dispatchEvent(new Event(type))
    // 따라붙는 반복이 목표에 닿을 때까지
    await vi.advanceTimersByTimeAsync(2000)
})

const scrollTo = (y) => {
    window.scrollY = y
    return fire('scroll')
}

describe('useScrollProgress', () => {
    const { innerWidth, innerHeight } = window

    beforeEach(() => {
        vi.useFakeTimers({ toFake: ['requestAnimationFrame', 'cancelAnimationFrame', 'performance', 'setTimeout', 'clearTimeout'] })
        window.scrollY = 0
    })

    afterEach(() => {
        resize(innerWidth, innerHeight)
        window.scrollY = 0
    })

    it.each([[360, 640, 480], [375, 667, 435], [390, 844, 435], [412, 915, 435]])('휴대폰 %i×%i 첫 화면은 정한 값에서 시작해 무대가 화면에 있는 동안 1까지', async (width, height, top) => {
        resize(width, height)
        place(top)
        setMediaMatches(PHONE_QUERY, true)
        render(<Stage options={{ phoneFrom: 0.2 }} />)

        expect(progress()).toBeCloseTo(0.2)

        await scrollTo((top - height * 0.2) / 2)
        expect(progress()).toBeCloseTo(0.6)

        await scrollTo(top - height * 0.2)
        expect(progress()).toBe(1)
    })

    it('주소창이 접혀 높이만 바뀌면 값 유지, 화면을 돌려 폭이 바뀌면 다시 계산', async () => {
        resize(390, 750)
        place(435)
        setMediaMatches(PHONE_QUERY, true)
        render(<Stage options={{ phoneFrom: 0.2 }} />)
        await scrollTo(120)
        const before = progress()

        resize(390, 844)
        await fire('resize')
        expect(progress()).toBe(before)

        resize(667, 390)
        await fire('resize')
        expect(progress()).toBeCloseTo(0.2 + (0.8 * 120) / (435 - 390 * 0.2))
    })

    it('새로고침으로 스크롤이 복원된 채 시작하면 그 위치의 값', () => {
        resize(390, 844)
        place(435)
        setMediaMatches(PHONE_QUERY, true)
        window.scrollY = 300

        render(<Stage options={{ phoneFrom: 0.2 }} />)

        expect(progress()).toBe(1)
    })

    it('넓은 화면과 시작값을 정하지 않은 곳은 화면 안 위치 그대로', () => {
        resize(1440, 900)
        place(440)
        const { unmount } = render(<Stage options={{ phoneFrom: 0.2 }} />)
        expect(progress()).toBeCloseTo((900 * 0.95 - 440) / (900 * 0.75), 3)
        unmount()

        resize(390, 844)
        setMediaMatches(PHONE_QUERY, true)
        render(<Stage options={{ start: 0.9, span: 0.4 }} />)
        expect(progress()).toBeCloseTo((844 * 0.9 - 440) / (844 * 0.4), 3)
    })

    it('움직임 줄이기면 처음부터 완성 상태', () => {
        place(435)
        setMediaMatches(PHONE_QUERY, true)
        setReducedMotion(true)

        render(<Stage options={{ phoneFrom: 0.2 }} />)

        expect(progress()).toBe(1)
    })
})
