import { describe, expect, it, vi } from 'vitest'
import {
    formatListenDate,
    listenDayLabel,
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

    it('들은 날 문구는 오늘·어제·올해의 월일·그 밖의 날짜', () => {
        vi.useFakeTimers()
        // 서울은 1월 1일이라 어제가 지난해. 어제 판단이 올해 여부보다 먼저
        vi.setSystemTime(new Date('2026-12-31T16:00:00Z'))
        expect(listenDayLabel('2027-01-01')).toBe('오늘 들음')
        expect(listenDayLabel('2026-12-31')).toBe('어제 들음')
        expect(listenDayLabel('2026-12-30')).toBe('2026.12.30 들음')

        vi.setSystemTime(new Date('2026-12-18T03:00:00Z'))
        expect(listenDayLabel('2026-03-05')).toBe('3월 5일 들음')
        expect(listenDayLabel('')).toBe('')
    })

    it('날짜 문자열을 시간대 변환 없이 그대로 표기', () => {
        expect(formatListenDate('2026-01-05')).toBe('2026.01.05')
        expect(formatListenDate(null)).toBe('')
        expect(listenMonthLabel('2026-01-05')).toBe('2026년 1월')
        expect(listenDayParts('2026-11-30')).toEqual({ day: '30', weekday: '월' })
        expect(listenDayParts('2026-03-01')).toEqual({ day: '1', weekday: '일' })
    })
})
