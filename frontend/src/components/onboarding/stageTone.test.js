import { act, renderHook, waitFor } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { loadCoverTone } from '../../hooks/useCoverTone'
import { contrastRatio, coverTone, FALLBACK_DARK, FALLBACK_LIGHT, parseHex, toOklch } from '../../utils/coverTone'
import { fanCovers, firstColoredCover, isColored, liftTone, mostVividCover, stageToneOf } from './stageTone'
import useStageTone from './useStageTone'

vi.mock('../../hooks/useCoverTone', () => ({ loadCoverTone: vi.fn() }))

// 밝기 하한(0.45)보다 밝아 그대로 쓰이는 색. PALE은 채도가 낮음
const BLUE = coverTone([60, 130, 220])
const RED = coverTone([220, 90, 90])
const PALE = coverTone([150, 170, 190])
const MAROON = coverTone([80, 10, 20])
const lch = (tone) => toOklch(parseHex(tone.cover))
// 저장소에서 읽은 색처럼 값은 같고 객체만 다른 무채색
const stored = (tone) => JSON.parse(JSON.stringify(tone))
const TONES = { black: stored(FALLBACK_DARK), white: stored(FALLBACK_LIGHT), blue: BLUE, red: RED, pale: PALE, maroon: MAROON }

beforeEach(() => {
    loadCoverTone.mockReset()
    loadCoverTone.mockImplementation((url) => Promise.resolve(TONES[url]))
})

describe('스테이지 색 규칙', () => {
    it('무채색은 객체가 아니라 색 값으로 가려 새로고침 뒤 저장소에서 읽은 색도 걸러 냄', () => {
        expect(isColored(TONES.black)).toBe(false)
        expect(isColored(TONES.white)).toBe(false)
        expect(isColored(BLUE)).toBe(true)
    })

    it('검정·흰 커버를 건너뛰고 색이 있는 첫 커버를 고르며, 모두 무채색이면 null', async () => {
        await expect(firstColoredCover(['black', 'white', 'blue', 'red'])).resolves.toEqual({ url: 'blue', tone: BLUE })
        await expect(firstColoredCover(['black', 'white'])).resolves.toBeNull()
    })

    it('어두운 커버 색은 색조를 지킨 채 밝기 0.45까지 올리고, 그보다 밝은 색은 그대로 둠', () => {
        expect(lch(MAROON).L).toBeLessThan(0.45)
        const lifted = liftTone(MAROON)
        expect(lch(lifted).L).toBeCloseTo(0.45, 1)
        expect(Math.abs(lch(lifted).h - lch(MAROON).h)).toBeLessThan(6)
        expect(liftTone(BLUE)).toBe(BLUE)
    })

    it('커버 하나의 색을 쓸 때 무채색은 밝기를 올리지 않고 그대로 둠', () => {
        expect(stageToneOf(TONES.black)).toBe(TONES.black)
        expect(stageToneOf(TONES.white)).toBe(TONES.white)
        expect(stageToneOf(MAROON)).toEqual(liftTone(MAROON))
    })

    it('가장 선명한 커버는 무채색을 빼고 고르며, 모두 무채색이면 null', async () => {
        await expect(mostVividCover(['black', 'pale', 'blue', 'white'])).resolves.toEqual({ url: 'blue', tone: BLUE })
        await expect(mostVividCover(['maroon', 'pale'])).resolves.toEqual({ url: 'maroon', tone: liftTone(MAROON) })
        await expect(mostVividCover(['black', 'white'])).resolves.toBeNull()
        await expect(mostVividCover([])).resolves.toBeNull()
    })

    const settle = () => act(() => new Promise((done) => { setTimeout(done, 0) }))
    const renderTone = (props) => renderHook((next) => useStageTone(next), { initialProps: { covers: [], fallbacks: ['black', 'pale', 'red'], ready: true, empty: true, ...props } })

    it('고르기 전에는 가장 선명한 인기 곡 색, 고르면 그 커버 색, 무채색만 남으면 이전 색, 모두 풀면 다시 인기 곡 색', async () => {
        const { result, rerender } = renderTone()
        expect(result.current.tone).toBe(FALLBACK_LIGHT)
        await waitFor(() => expect(result.current).toEqual({ url: 'red', tone: RED }))

        const fallbacks = ['black', 'pale', 'red']
        rerender({ covers: ['white', 'blue'], fallbacks, ready: true, empty: false })
        await waitFor(() => expect(result.current).toEqual({ url: 'blue', tone: BLUE }))

        rerender({ covers: ['black'], fallbacks, ready: true, empty: false })
        await settle()
        expect(result.current.tone).toBe(BLUE)

        rerender({ covers: [], fallbacks, ready: true, empty: true })
        await waitFor(() => expect(result.current.tone).toBe(RED))
    })

    it('흑백 커버만 남긴 사람도 검정이 아니라 인기 곡 색으로 시작하고, 인기 곡도 없으면 연회색', async () => {
        const { result } = renderTone({ covers: ['black', 'white'], empty: false })
        await waitFor(() => expect(result.current).toEqual({ url: 'red', tone: RED }))

        const none = renderTone({ covers: ['black'], fallbacks: [], empty: false })
        await settle()
        expect(none.result.current.tone).toBe(FALLBACK_LIGHT)
    })

    it('후보를 아직 받는 중이면 색을 바꾸지 않음', async () => {
        const { result, rerender } = renderTone({ covers: ['blue'], empty: false })
        await waitFor(() => expect(result.current.tone).toBe(BLUE))

        rerender({ covers: [], fallbacks: ['red'], ready: false, empty: true })
        await settle()
        expect(result.current.tone).toBe(BLUE)
    })

    it('뽑은 색 위의 글자는 밝은 면과 어두운 면 모두 4.5:1 이상', () => {
        const over = (value, under) => {
            if (value.startsWith('#')) return parseHex(value)
            const [r, g, b, a] = value.match(/[\d.]+/g).map(Number)
            return [r, g, b].map((v, i) => v * a + under[i] * (1 - a))
        }
        const samples = [0, 60, 120, 180, 240].flatMap((r) => [0, 60, 120, 180, 240].flatMap((g) => [0, 60, 120, 180, 240].map((b) => liftTone(coverTone([r, g, b])))))
        samples.forEach(({ cover, vars }) => {
            const surface = parseHex(cover)
            const fill = over(vars['--mb-on-cover-hover'], surface)
            for (const name of ['--mb-on-cover', '--mb-on-cover-2-fill']) {
                expect(contrastRatio(over(vars[name], surface), surface)).toBeGreaterThanOrEqual(4.5)
                expect(contrastRatio(over(vars[name], fill), fill)).toBeGreaterThanOrEqual(4.5)
            }
        })
    })
})

describe('커버 부채 고르기', () => {
    it('한 장르만 고르면 그 장르 커버로, 여러 장르면 최근 장르부터 한 장씩 돌아가며 채움', () => {
        expect(fanCovers([['a1', 'a2', 'a3', 'a4', 'a5', 'a6']])).toEqual(['a1', 'a2', 'a3', 'a4', 'a5'])
        expect(fanCovers([['b1', 'b2', 'b3'], ['a1', 'a2']], ['p1'])).toEqual(['b1', 'a1', 'b2', 'a2', 'b3'])
    })

    it('모자라면 인기 곡으로 채우고 같은 커버는 한 번만', () => {
        expect(fanCovers([['a1', 'a1']], ['p1', 'a1', 'p2', 'p3', 'p4', 'p5'])).toEqual(['a1', 'p1', 'p2', 'p3', 'p4'])
        expect(fanCovers([], ['p1', 'p2'])).toEqual(['p1', 'p2'])
    })
})
