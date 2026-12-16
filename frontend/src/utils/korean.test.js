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

    it('묵음 e로 끝나는 영문 이름은 그 앞 l·m·n 소리를 받침으로 봄', () => {
        expect(withAndParticle('Adele')).toBe('Adele과')
        expect(withAndParticle('Nicole')).toBe('Nicole과')
        expect(withAndParticle('i-dle')).toBe('i-dle과')
        expect(withObjectParticle('Apple')).toBe('Apple을')
        expect(withObjectParticle('Die With A Smile')).toBe('Die With A Smile을')
        expect(withAndParticle('Post Malone')).toBe('Post Malone과')
        expect(withAndParticle('Lil Wayne')).toBe('Lil Wayne과')
        expect(withObjectParticle('Call Out My Name')).toBe('Call Out My Name을')
        expect(withObjectParticle('혼자 (Alone)')).toBe('혼자 (Alone)을')
        expect(withAndParticle('Anne')).toBe('Anne과')
        expect(withAndParticle('Jackson Browne')).toBe('Jackson Browne과')
    })

    it('소리 나는 e와 l·m·n이 아닌 묵음 e는 받침 없음', () => {
        expect(withObjectParticle('Call Me')).toBe('Call Me를')
        expect(withObjectParticle('Love Me')).toBe('Love Me를')
        expect(withAndParticle('Daphne')).toBe('Daphne와')
        expect(withObjectParticle('Salome')).toBe('Salome를')
        expect(withObjectParticle('Anime')).toBe('Anime를')
        expect(withObjectParticle('Finale')).toBe('Finale를')
        expect(withAndParticle('Wale')).toBe('Wale와')
        expect(withObjectParticle('Someone Like You')).toBe('Someone Like You를')
        expect(withAndParticle('Grace')).toBe('Grace와')
        expect(withObjectParticle('Hope')).toBe('Hope를')
        expect(withObjectParticle('Happier Than Ever')).toBe('Happier Than Ever를')
        expect(withAndParticle('Le')).toBe('Le와')
    })

    it('악센트가 있는 단어는 묵음 e로 보지 않음', () => {
        expect(withAndParticle('Beyoncé')).toBe('Beyoncé와')
        expect(withObjectParticle('Perdóname')).toBe('Perdóname를')
        expect(withObjectParticle('Perdóname'.normalize('NFD'))).toBe(`${'Perdóname'.normalize('NFD')}를`)
    })

    it('철자 규칙과 소리가 다른 단어는 마지막 단어 전체가 같을 때만 예외 적용', () => {
        expect(withAndParticle('Red Velvet')).toBe('Red Velvet과')
        expect(withAndParticle('Avril Lavigne')).toBe('Avril Lavigne과')
        expect(withObjectParticle('Beat It')).toBe('Beat It을')
        expect(withObjectParticle('Stressed Out')).toBe('Stressed Out을')
        expect(withObjectParticle('Edit')).toBe('Edit를')
        expect(withObjectParticle('Tonight')).toBe('Tonight를')
    })
})
