import { describe, expect, it } from 'vitest'
import { artistKey, songKey, titleKey } from './songIdentity'

// 백엔드 SearchResultDuplicatesTests와 같은 사례
describe('songIdentity', () => {
    it('대소문자·공백·기호·전각 문자만 다른 제목은 같은 키', () => {
        expect(titleKey('  THUNDER ')).toBe('thunder')
        expect(titleKey("Don't Stop")).toBe(titleKey('Dont  Stop'))
        expect(titleKey('ＴＨＵＮＤＥＲ')).toBe('thunder')
        expect(titleKey('봄날 (Spring Day)')).toBe('봄날springday')
    })

    it('라이브·리믹스·리마스터 표기는 다른 곡', () => {
        const original = titleKey('Thunder')
        expect(titleKey('Thunder (Live in Vegas)')).not.toBe(original)
        expect(titleKey('Thunder (Official Remix)')).not.toBe(original)
        expect(titleKey('Wonderwall - 2014 Remaster')).not.toBe(titleKey('Wonderwall'))
    })

    it('참여 아티스트의 순서·구분자 표기가 달라도 같은 키', () => {
        const key = artistKey('IU & SUGA')
        expect(artistKey('SUGA, IU')).toBe(key)
        expect(artistKey('IU (feat. SUGA)')).toBe(key)
        expect(artistKey('IU featuring SUGA')).toBe(key)
        expect(artistKey('IU with SUGA')).toBe(key)
        expect(artistKey('IU')).not.toBe(key)
    })

    it('제목을 알 수 없으면 null, 아티스트가 다르면 다른 곡', () => {
        expect(songKey(null, 'Artist')).toBeNull()
        expect(songKey('', 'Artist')).toBeNull()
        expect(songKey('!!!', 'Artist')).toBeNull()
        expect(songKey('Believer', 'Imagine Dragons')).not.toBe(songKey('Believer', 'Someone Else'))
        expect(songKey('Believer', 'Imagine Dragons')).toBe(songKey('BELIEVER', 'imagine dragons'))
    })
})
