import { describe, expect, it } from 'vitest'
import { contrastRatio, parseHex, toOklch } from '../../utils/coverTone'
import { glowColor, NEUTRAL_GLOW } from './useGlowColor'

const WHITE = [255, 255, 255]

// [색, 픽셀 수] 목록 → RGBA 배열
const pixels = (...groups) => groups.flatMap(([rgb, count]) => Array.from({ length: count }, () => [...rgb, 255]).flat())

const oklch = (hex) => toOklch(parseHex(hex))

describe('glowColor', () => {
    it('흰 바탕에 색이 조금 있는 커버는 그 색조를 살려 흰 바탕에서 보일 만큼 진하게', () => {
        const { L, C, h } = oklch(glowColor(pixels([WHITE, 85], [[150, 190, 205], 15])))

        expect(h).toBeGreaterThan(200)
        expect(h).toBeLessThan(250)
        expect(C).toBeGreaterThan(0.06)
        expect(L).toBeLessThanOrEqual(0.61)
    })

    it('전체가 밝은 커버도 흰 바탕과 구분됨', () => {
        expect(contrastRatio(parseHex(glowColor(pixels([[250, 244, 200], 100]))), WHITE)).toBeGreaterThan(3)
    })

    it('원색 커버는 네온처럼 튀지 않게 채도를 누름', () => {
        expect(oklch(glowColor(pixels([[0, 255, 60], 100]))).C).toBeLessThanOrEqual(0.125)
    })

    it.each([
        ['흰 커버', pixels([WHITE, 100])],
        ['검은 커버', pixels([[10, 10, 10], 100])],
        ['색이 몇 픽셀뿐인 흑백 커버', pixels([[60, 60, 60], 97], [[200, 30, 30], 3])],
    ])('%s는 중간 밝기 회색', (_name, data) => {
        expect(glowColor(data)).toBe(NEUTRAL_GLOW)
        expect(oklch(NEUTRAL_GLOW).L).toBeCloseTo(0.55, 1)
    })

    it('두 색이 섞이면 넓고 진한 쪽', () => {
        const { h } = oklch(glowColor(pixels([[180, 40, 40], 40], [[60, 90, 200], 15], [WHITE, 45])))

        expect(h).toBeLessThan(60)
    })
})
