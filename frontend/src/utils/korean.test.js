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

    it('숫자 뒤 단위 약어는 단위 이름의 끝소리로 판별', () => {
        expect(withAndParticle('10cm')).toBe('10cm와')
        expect(withObjectParticle('10cm')).toBe('10cm를')
        expect(withAndParticle('‘10cm’')).toBe('‘10cm’와')
        expect(withAndParticle('100 km')).toBe('100 km와')
        expect(withAndParticle('5kg')).toBe('5kg과')
        expect(withObjectParticle('500mg')).toBe('500mg을')
        expect(withAndParticle('128GB')).toBe('128GB와')
    })

    it('숫자가 앞에 없으면 단위로 보지 않고 영문 끝소리 규칙을 따름', () => {
        expect(withAndParticle('Jay Park')).toBe('Jay Park와')
        expect(withAndParticle('Hmm')).toBe('Hmm과')
        expect(withAndParticle('Pam')).toBe('Pam과')
        expect(withAndParticle('5G')).toBe('5G와')
    })
})
