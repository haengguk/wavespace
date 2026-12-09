import { describe, expect, it } from 'vitest'
import { withAndParticle, withObjectParticle } from './korean'

describe('korean particles', () => {
    it('한글 받침 유무에 따라 목적격·공동격 조사를 정확히 선택', () => {
        expect(withObjectParticle('곡')).toBe('곡을')
        expect(withObjectParticle('앨범')).toBe('앨범을')
        expect(withObjectParticle('아티스트')).toBe('아티스트를')
        expect(withObjectParticle('리스트')).toBe('리스트를')
        expect(withAndParticle('검정치마')).toBe('검정치마와')
        expect(withAndParticle('실리카겔')).toBe('실리카겔과')
    })

    it('끝 문장부호·괄호를 제외한 마지막 글자 기준으로 받침 판별', () => {
        expect(withObjectParticle('사랑해!')).toBe('사랑해!를')
        expect(withObjectParticle('봄날...')).toBe('봄날...을')
        expect(withObjectParticle('밤편지 (2017)')).toBe('밤편지 (2017)을')
        expect(withAndParticle('안녕?')).toBe('안녕?과')
    })

    it('영문·숫자 끝소리 규칙에 따라 조사를 선택', () => {
        expect(withAndParticle('Radiohead')).toBe('Radiohead와')
        expect(withAndParticle('Queen')).toBe('Queen과')
        expect(withAndParticle('Rock')).toBe('Rock과')
        expect(withObjectParticle('Pop')).toBe('Pop을')
        expect(withAndParticle('BTS')).toBe('BTS와')
    })
})
