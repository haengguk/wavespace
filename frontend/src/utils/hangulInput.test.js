import { describe, expect, it } from 'vitest'
import { endsWithHangulSyllable, endsWithIncompleteHangul } from './hangulInput'

describe('hangulInput', () => {
    it('끝 글자가 자음·모음뿐이면 미완성 한글', () => {
        ;['ㄴ', '뉴ㅈ', 'ㅋㅋ', 'aespa ㅇ', '아ㅣ', 'ᄀ'].forEach((text) => {
            expect(endsWithIncompleteHangul(text)).toBe(true)
        })
        ;['', '뉴', '뉴진스', 'aespa', 'ㄴ1', '아이유!'].forEach((text) => {
            expect(endsWithIncompleteHangul(text)).toBe(false)
        })
    })

    it('끝 글자가 완성 음절인지 판별', () => {
        expect(endsWithHangulSyllable('뉴진스')).toBe(true)
        expect(endsWithHangulSyllable('뉴ㅈ')).toBe(false)
        expect(endsWithHangulSyllable('aespa')).toBe(false)
        expect(endsWithHangulSyllable('')).toBe(false)
    })
})
