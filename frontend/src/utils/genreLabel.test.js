import { describe, expect, it } from 'vitest'
import { genreLabel } from './genreLabel'

describe('genreLabel', () => {
    it('iTunes 장르를 순위 필터와 같은 한글 묶음 이름으로', () => {
        expect(genreLabel('Alternative')).toBe('얼터너티브/인디')
        expect(genreLabel('hip-hop/rap')).toBe('힙합/랩')
        expect(genreLabel('Singer/Songwriter')).toBe('포크/어쿠스틱')
        expect(genreLabel('K-Pop')).toBe('K-Pop')
    })

    it('묶음 밖 장르는 원래 이름, 빈 값은 빈 문자열', () => {
        expect(genreLabel('Reggae')).toBe('Reggae')
        expect(genreLabel('  ')).toBe('')
        expect(genreLabel(null)).toBe('')
    })
})
