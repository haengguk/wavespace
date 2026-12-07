import { describe, expect, it } from 'vitest'
import {
    formatReleaseDate,
    formatReleaseDay,
    recordTypeLabel,
    releaseTitle,
    releaseYear,
    splitReleaseName,
    weekLabel,
    weeksBefore,
} from './release'

describe('release', () => {
    it('발매일을 시간대와 무관하게 그 날짜 그대로 표시', () => {
        expect(formatReleaseDay('2026-11-27')).toBe('11월 27일')
        expect(formatReleaseDate('2026-01-05')).toBe('2026년 1월 5일')
        expect(releaseYear('2026-01-05')).toBe(2026)
        expect(formatReleaseDay(null)).toBe('')
        expect(releaseYear('잘못된 값')).toBeNull()
    })

    it('발매 형태 이름과 제목 끝의 형태 표시를 정리', () => {
        expect(recordTypeLabel('EP')).toBe('EP')
        expect(recordTypeLabel('SINGLE')).toBe('싱글')
        expect(recordTypeLabel(null)).toBeNull()
        expect(releaseTitle('Whiplash - EP')).toBe('Whiplash')
        expect(releaseTitle('Supernova - Single')).toBe('Supernova')
        expect(releaseTitle('Live - Single Night')).toBe('Live - Single Night')
        expect(splitReleaseName('Whiplash - EP')).toEqual({ title: 'Whiplash', kind: 'EP' })
        expect(splitReleaseName('Armageddon')).toEqual({ title: 'Armageddon', kind: '앨범' })
    })

    it('월요일 시작 달력 주로 몇 주 전인지 셈', () => {
        // 2026-12-03은 목요일. 그 주 월요일은 11-30
        expect(weeksBefore('2026-12-03', '2026-12-03')).toBe(0)
        expect(weeksBefore('2026-11-30', '2026-12-03')).toBe(0)
        expect(weeksBefore('2026-11-29', '2026-12-03')).toBe(1)
        expect(weeksBefore('2026-11-23', '2026-12-03')).toBe(1)
        expect(weeksBefore('2026-11-05', '2026-12-03')).toBe(4)
        expect(weekLabel(0)).toBe('이번 주')
        expect(weekLabel(1)).toBe('지난주')
        expect(weekLabel(3)).toBe('3주 전')
    })
})
