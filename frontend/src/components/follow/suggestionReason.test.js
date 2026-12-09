import { describe, expect, it } from 'vitest'
import { suggestionReason } from './suggestionReason'

describe('suggestionReason', () => {
    it.each([
        ['취향 일치가 있으면 장르보다 먼저', { matchPercent: 80, overlappingGenres: ['팝'], bio: '소개' }, '취향 일치 80%'],
        ['0%도 값으로 봄', { matchPercent: 0, overlappingGenres: ['팝'] }, '취향 일치 0%'],
        ['취향 일치가 없으면 겹치는 장르', { matchPercent: null, overlappingGenres: ['팝', '록'], bio: '소개' }, '겹치는 장르 팝, 록'],
        ['장르도 없으면 소개글', { matchPercent: null, overlappingGenres: [], bio: '밤에 듣는 음악' }, '밤에 듣는 음악'],
        ['아무것도 없으면 기본 문구', { overlappingGenres: [], bio: '' }, '최근 활동이 있는 사용자'],
    ])('%s', (_, person, expected) => {
        expect(suggestionReason(person)).toBe(expected)
    })
})
