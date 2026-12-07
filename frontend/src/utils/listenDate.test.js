import { describe, expect, it, vi } from 'vitest'
import {
    formatListenDate,
    listenDayParts,
    listenMonthLabel,
    todayIso,
    validateListenDate,
} from './listenDate'

describe('listenDate', () => {
    it('오늘은 브라우저 시간대와 무관하게 서울 기준', () => {
        vi.useFakeTimers()
        // UTC 12월 2일 16시 = 서울 12월 3일 1시
        vi.setSystemTime(new Date('2026-12-02T16:00:00Z'))
        expect(todayIso()).toBe('2026-12-03')

        vi.setSystemTime(new Date('2026-12-02T14:59:59Z'))
        expect(todayIso()).toBe('2026-12-02')
    })

    it('들은 날 범위: 빈 값·1900년 이전·미래는 거절', () => {
        vi.useFakeTimers()
        vi.setSystemTime(new Date('2026-12-02T16:00:00Z'))

        expect(validateListenDate('')).toBe('들은 날을 선택해 주세요.')
        expect(validateListenDate('1899-12-31')).toBe('1900년 이후 날짜만 기록할 수 있습니다.')
        expect(validateListenDate('1900-01-01')).toBe('')
        expect(validateListenDate('2026-12-03')).toBe('')
        expect(validateListenDate('2026-12-04')).toBe('오늘 이후 날짜는 기록할 수 없습니다.')
    })

    it('날짜 문자열을 시간대 변환 없이 그대로 표기', () => {
        expect(formatListenDate('2026-01-05')).toBe('2026.01.05')
        expect(formatListenDate(null)).toBe('')
        expect(listenMonthLabel('2026-01-05')).toBe('2026년 1월')
        expect(listenDayParts('2026-11-30')).toEqual({ day: '30', weekday: '월' })
        expect(listenDayParts('2026-03-01')).toEqual({ day: '1', weekday: '일' })
    })
})
