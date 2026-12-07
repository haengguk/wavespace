import { describe, expect, it } from 'vitest'
import { distributionCounts, formatAverage, formatRating, roundToHalf } from './rating'

describe('rating', () => {
    it('반 별 단위로 반올림', () => {
        expect(roundToHalf(3.74)).toBe(3.5)
        expect(roundToHalf(3.75)).toBe(4)
        expect(roundToHalf('잘못된 값')).toBe(0)
    })

    it('개인 평점은 정수면 정수, 반이면 소수 한 자리', () => {
        expect(formatRating(4)).toBe('4')
        expect(formatRating(4.5)).toBe('4.5')
        expect(formatRating(0)).toBe('0')
        expect(formatRating(5)).toBe('5')
    })

    it('평균은 항상 소수 첫째 자리', () => {
        expect(formatAverage(4)).toBe('4.0')
        expect(formatAverage(null)).toBe('0.0')
    })

    it('분포는 0.5점부터 5점까지 10칸, 빠진 칸은 0', () => {
        const counts = distributionCounts([{ rating: 0.5, count: 2 }, { rating: '5', count: 7 }])
        expect(counts).toHaveLength(10)
        expect(counts[0]).toBe(2)
        expect(counts[9]).toBe(7)
        expect(counts.slice(1, 9).every((count) => count === 0)).toBe(true)
        expect(distributionCounts(undefined)).toEqual(Array(10).fill(0))
    })
})
