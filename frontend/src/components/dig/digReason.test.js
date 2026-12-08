import { describe, expect, it } from 'vitest'
import { digReasonText } from './digReason'

const reason = (overrides) => ({
    seedArtist: null, seedKind: null, rating: null, users: [], totalUserCount: 0, list: null, genreLabel: null, ...overrides,
})

describe('digReasonText', () => {
    it('시드 경로와 받침에 맞춰 비슷한 아티스트·아는 아티스트 근거를 만듦', () => {
        expect(digReasonText({ source: 'SIMILAR_ARTIST', reason: reason({ seedArtist: { name: '검정치마' }, seedKind: 'RATING', rating: 4 }) }))
            .toBe('4점을 준 검정치마와 비슷한 아티스트')
        expect(digReasonText({ source: 'SIMILAR_ARTIST', reason: reason({ seedArtist: { name: '실리카겔' }, seedKind: 'DIG_SAVE' }) }))
            .toBe('디깅에서 담은 실리카겔과 비슷한 아티스트')
        expect(digReasonText({ source: 'SIMILAR_ARTIST', reason: reason({ seedArtist: { name: 'Radiohead' }, seedKind: 'SEED' }) }))
            .toBe('Radiohead와 비슷한 아티스트')
        expect(digReasonText({ source: 'SIMILAR_ARTIST', reason: reason({ seedArtist: { name: 'Queen' }, seedKind: 'SEED' }) }))
            .toBe('Queen과 비슷한 아티스트')
        expect(digReasonText({ source: 'KNOWN_ARTIST', reason: reason({ seedArtist: { name: '혁오' }, seedKind: 'LISTEN_LATER' }) }))
            .toBe('나중에 듣기에 담은 혁오의 다른 곡')
    })

    it('친구 평가는 한 명이면 별점을, 여러 명이면 인원을 보여 줌', () => {
        expect(digReasonText({ source: 'FRIEND_RATING', reason: reason({ users: [{ id: 1, username: '민수', rating: 4.5 }], totalUserCount: 1 }) }))
            .toBe('민수님이 4.5점을 남긴 곡')
        expect(digReasonText({ source: 'FRIEND_RATING', reason: reason({ users: [{ id: 1, username: '민수', rating: 4.5 }], totalUserCount: 3 }) }))
            .toBe('민수님 외 2명이 높게 평가한 곡')
    })

    it('근거 재료가 없으면 지어내지 않고 빈 값', () => {
        expect(digReasonText({ source: 'SIMILAR_ARTIST', reason: reason({}) })).toBe('')
        expect(digReasonText({ source: 'LIST_NEIGHBOR', reason: reason({}) })).toBe('')
        expect(digReasonText({ source: 'CHART', reason: reason({}) })).toBe('지금 차트에 있는 곡')
    })
})
