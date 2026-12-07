import { describe, expect, it } from 'vitest'
import { formatMonthDay, formatMonthDayTime, formatShare, intensityStep, parseRange } from './adminStats'

describe('adminStats', () => {
    it('LocalDate는 시간대와 관계없이 그 날짜 그대로 표시', () => {
        expect(formatMonthDay('2026-12-01')).toBe('12월 1일')
        expect(formatMonthDayTime('2026-12-03T14:20:00')).toBe('12월 3일 14:20')
    })

    it('기간은 7·30·90만 받고 그 밖은 30', () => {
        expect(parseRange('90')).toBe('90')
        expect(parseRange('14')).toBe('30')
        expect(parseRange(null)).toBe('30')
    })

    it('비율이 없으면(분모 10 미만) n/N, 있으면 백분율', () => {
        expect(formatShare({ count: 2, of: 4, ratio: null })).toBe('2/4')
        expect(formatShare({ count: 4, of: 10, ratio: 0.4 })).toBe('40%')
    })

    it('진하기 단계는 0·15·30·50% 경계로 나뉨', () => {
        expect(intensityStep(0)).toBe(0)
        expect(intensityStep(0.1)).toBe(1)
        expect(intensityStep(0.15)).toBe(2)
        expect(intensityStep(0.3)).toBe(3)
        expect(intensityStep(0.5)).toBe(4)
    })
})
