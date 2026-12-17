import { describe, expect, it } from 'vitest'
import { genreLabel } from './genreLabel'

describe('genreLabel', () => {
    it('iTunes 장르를 순위 필터와 같은 한글 묶음 이름으로', () => {
        expect(genreLabel('Alternative')).toBe('얼터너티브/인디')
        expect(genreLabel('hip-hop/rap')).toBe('힙합/랩')
        expect(genreLabel('Singer/Songwriter')).toBe('포크/어쿠스틱')
        expect(genreLabel('K-Pop')).toBe('K-Pop')
        expect(genreLabel('j-pop')).toBe('J-Pop')
    })

    it('묶음 밖 장르는 따로 정한 한글 이름. 한글로 같은 소리인 장르는 구별', () => {
        expect(genreLabel('Blues')).toBe('블루스')
        expect(genreLabel('Korean Hip-Hop')).toBe('한국 힙합')
        expect(genreLabel('Música tropical')).toBe('트로피컬')
        expect(genreLabel('Punk')).toBe('펑크 록')
        expect(genreLabel('Funk')).toBe('펑크(Funk)')
        expect(genreLabel('Anime')).toBe('애니메이션')
    })

    it('표에 없거나 이미 한글인 장르는 원래 이름, 빈 값은 빈 문자열', () => {
        expect(genreLabel('Zydeco')).toBe('Zydeco')
        expect(genreLabel('한국 록')).toBe('한국 록')
        expect(genreLabel('  ')).toBe('')
        expect(genreLabel(null)).toBe('')
    })
})
