import { describe, expect, it } from 'vitest'
import { formatDate, formatDateTime } from './formatDate'
import { formatRelativeTime } from './formatRelativeTime'

// 현지 시각 문자열과 Date 생성자만 써서 실행 환경의 시간대와 무관
const NOW = new Date(2026, 11, 3, 15, 0).getTime()

describe('formatRelativeTime', () => {
    it('1분 미만은 방금 전, 미래 시각도 방금 전', () => {
        expect(formatRelativeTime('2026-12-03T14:59:30', NOW)).toBe('방금 전')
        expect(formatRelativeTime('2026-12-03T15:05:00', NOW)).toBe('방금 전')
    })

    it('분·시간·일 단위 경계', () => {
        expect(formatRelativeTime('2026-12-03T14:59:00', NOW)).toBe('1분 전')
        expect(formatRelativeTime('2026-12-03T14:00:01', NOW)).toBe('59분 전')
        expect(formatRelativeTime('2026-12-03T14:00:00', NOW)).toBe('1시간 전')
        expect(formatRelativeTime('2026-12-02T15:00:01', NOW)).toBe('23시간 전')
        expect(formatRelativeTime('2026-12-02T15:00:00', NOW)).toBe('1일 전')
        expect(formatRelativeTime('2026-11-26T15:00:01', NOW)).toBe('6일 전')
    })

    it('일주일 이후는 날짜, 연도를 넘겨도 날짜', () => {
        expect(formatRelativeTime('2026-11-26T15:00:00', NOW)).toBe('2026.11.26')
        expect(formatRelativeTime('2025-12-31T23:00:00', NOW)).toBe('2025.12.31')
    })

    it('잘못된 값은 빈 문자열', () => {
        expect(formatRelativeTime('어제', NOW)).toBe('')
        expect(formatRelativeTime(undefined, NOW)).toBe('')
    })
})

describe('formatDate', () => {
    it('날짜·날짜와 시각, 빈 값과 잘못된 값은 빈 문자열', () => {
        expect(formatDate('2026-01-05T09:07:00')).toBe('2026.01.05')
        expect(formatDateTime('2026-01-05T09:07:00')).toBe('2026.01.05 09:07')
        expect(formatDate(null)).toBe('')
        expect(formatDate('잘못된 날짜')).toBe('')
        expect(formatDateTime('')).toBe('')
    })
})
