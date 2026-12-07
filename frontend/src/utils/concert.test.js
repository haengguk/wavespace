import { describe, expect, it, vi } from 'vitest'
import {
    KOPIS_ID_PATTERN,
    SETLIST_ID_PATTERN,
    areaLabel,
    artistPath,
    formatConcertPeriod,
    parseLocalDate,
    periodRange,
} from './concert'

const NBSP = String.fromCharCode(0xa0)

describe('concert', () => {
    it('이번 주는 월요일부터 일요일까지', () => {
        // 2026-12-03 목요일
        expect(periodRange('week', new Date(2026, 11, 3))).toEqual({ from: '2026-11-30', to: '2026-12-06' })
        // 일요일은 그 주의 끝
        expect(periodRange('week', new Date(2026, 11, 6))).toEqual({ from: '2026-11-30', to: '2026-12-06' })
        // 월요일은 그 주의 시작, 해 넘김
        expect(periodRange('week', new Date(2026, 11, 28))).toEqual({ from: '2026-12-28', to: '2027-01-03' })
    })

    it('이번 달은 1일부터 말일까지, 전체는 범위 없음', () => {
        expect(periodRange('month', new Date(2026, 1, 15))).toEqual({ from: '2026-02-01', to: '2026-02-28' })
        expect(periodRange('month', new Date(2028, 1, 15))).toEqual({ from: '2028-02-01', to: '2028-02-29' })
        expect(periodRange('all', new Date(2026, 11, 3))).toBeNull()
    })

    it('날짜 문자열을 현지 자정으로 해석', () => {
        const date = parseLocalDate('2026-12-03')
        expect([date.getFullYear(), date.getMonth(), date.getDate(), date.getHours()]).toEqual([2026, 11, 3, 0])
        expect(parseLocalDate('')).toBeNull()
    })

    it('공연 기간 표기: 올해는 연도 생략, 해를 넘기면 양쪽에 연도', () => {
        vi.useFakeTimers()
        vi.setSystemTime(new Date(2026, 11, 3, 12))

        expect(formatConcertPeriod('2026-12-05', '2026-12-05')).toBe(`12.5${NBSP}(토)`)
        expect(formatConcertPeriod('2026-12-05', '2026-12-07')).toBe(`12.5${NBSP}(토) ~ 12.7${NBSP}(월)`)
        expect(formatConcertPeriod('2026-12-31', '2027-01-02'))
            .toBe(`2026.12.31${NBSP}(목) ~ 2027.1.2${NBSP}(토)`)
        expect(formatConcertPeriod('2027-03-01', null)).toBe(`2027.3.1${NBSP}(월)`)
        expect(formatConcertPeriod('2026-12-05', null, { openRun: true })).toBe(`12.5${NBSP}(토) ~ 오픈런`)
        expect(formatConcertPeriod('2026-12-05', null, { full: true })).toBe(`2026.12.5${NBSP}(토)`)
        expect(formatConcertPeriod(null, '2026-12-05')).toBe('')
    })

    it('공연·세트리스트 ID는 서버 검증과 같은 형식', () => {
        expect(KOPIS_ID_PATTERN.test('PF123456')).toBe(true)
        expect(KOPIS_ID_PATTERN.test('PF')).toBe(false)
        expect(KOPIS_ID_PATTERN.test('PF123456789012345')).toBe(false)
        expect(KOPIS_ID_PATTERN.test('pf123')).toBe(false)
        expect(SETLIST_ID_PATTERN.test('63de4613')).toBe(true)
        expect(SETLIST_ID_PATTERN.test('63DE4613')).toBe(false)
        expect(SETLIST_ID_PATTERN.test('12345')).toBe(false)
    })

    it('지역 짧은 이름과 아티스트 주소', () => {
        expect(areaLabel('전남광주통합특별시')).toBe('광주·전남')
        expect(areaLabel('모르는 지역')).toBe('모르는 지역')
        expect(artistPath({ name: 'AC/DC', itunesArtistId: 42 })).toBe('/artists/AC%2FDC?id=42')
        expect(artistPath({ name: '아이유' })).toBe(`/artists/${encodeURIComponent('아이유')}`)
    })
})
