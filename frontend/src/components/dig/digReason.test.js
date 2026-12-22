import { describe, expect, it } from 'vitest'
import { digReasonParts, digReasonText } from './digReason'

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

    it('한 다리 건넌 아티스트는 시드와 거쳐 온 아티스트를 함께 보여 주고, 하나라도 없으면 빈 값', () => {
        const seedArtist = { name: '빈지노' }
        const viaArtist = { name: '다이나믹 듀오' }
        expect(digReasonText({ source: 'SIMILAR_OF_SIMILAR', reason: reason({ seedArtist, seedKind: 'SEED', viaArtist }) }))
            .toBe('빈지노와 비슷한 다이나믹 듀오에서 이어진 아티스트')
        expect(digReasonText({ source: 'SIMILAR_OF_SIMILAR', reason: reason({ seedArtist: { name: 'Oasis' }, seedKind: 'SEED', viaArtist: { name: 'Blur' } }) }))
            .toBe('Oasis와 비슷한 Blur에서 이어진 아티스트')
        expect(digReasonText({ source: 'SIMILAR_OF_SIMILAR', reason: reason({ seedArtist, seedKind: 'SEED' }) })).toBe('')
        expect(digReasonText({ source: 'SIMILAR_OF_SIMILAR', reason: reason({ viaArtist }) })).toBe('')
    })

    it('친구 평가는 한 명이면 별점을, 여러 명이면 인원을 보여 줌', () => {
        expect(digReasonText({ source: 'FRIEND_RATING', reason: reason({ users: [{ id: 1, username: '민수', rating: 4.5 }], totalUserCount: 1 }) }))
            .toBe('민수님이 4.5점을 남긴 곡')
        expect(digReasonText({ source: 'FRIEND_RATING', reason: reason({ users: [{ id: 1, username: '민수', rating: 4.5 }], totalUserCount: 3 }) }))
            .toBe('민수님 외 2명이 높게 평가한 곡')
    })

    it('취향 이웃은 취향 일치를 앞에 붙이고, 주간 디깅에서 퍼센트가 비면 이름만으로 씀', () => {
        const neighbor = { id: 7, username: 'mellow_jin', rating: 5, matchPercent: 80 }
        expect(digReasonText({ source: 'TASTE_NEIGHBOR', reason: reason({ users: [neighbor], totalUserCount: 1 }) }))
            .toBe('취향이 80% 맞는 mellow_jin님이 5점을 남긴 곡')
        expect(digReasonText({ source: 'TASTE_NEIGHBOR', reason: reason({ users: [neighbor], totalUserCount: 2 }) }))
            .toBe('취향이 80% 맞는 mellow_jin님 외 1명이 높게 평가한 곡')
        expect(digReasonText({ source: 'TASTE_NEIGHBOR', reason: reason({ users: [{ ...neighbor, matchPercent: null }], totalUserCount: 1 }) }, { weekly: true }))
            .toBe('mellow_jin님이 5점을 남긴 곡')
        expect(digReasonText({ source: 'TASTE_NEIGHBOR', reason: reason({}) }, { weekly: true })).toBe('이번 주 디깅에 고른 곡')
        expect(digReasonText({ source: 'TASTE_NEIGHBOR', reason: reason({}) })).toBe('')
    })

    it('사람 이름은 링크로 그릴 수 있게 따로 된 조각', () => {
        const neighbor = { id: 7, username: 'mellow_jin', rating: 4.5, matchPercent: 0 }
        expect(digReasonParts({ source: 'TASTE_NEIGHBOR', reason: reason({ users: [neighbor], totalUserCount: 1 }) }))
            .toEqual(['취향이 0% 맞는 ', { userId: 7, username: 'mellow_jin' }, '님이 4.5점을 남긴 곡'])
        expect(digReasonParts({ source: 'FRIEND_RATING', reason: reason({ users: [neighbor], totalUserCount: 1 }) }))
            .toEqual([{ userId: 7, username: 'mellow_jin' }, '님이 4.5점을 남긴 곡'])
        expect(digReasonParts({ source: 'CHART', reason: reason({}) })).toEqual(['지금 차트에 있는 곡'])
    })

    it('리스트 추천 근거는 링크로 그릴 수 있게 리스트 조각을 따로 돌려줌', () => {
        const listCard = { source: 'LIST_NEIGHBOR', reason: reason({ list: { id: 42, title: '새벽 감성 플레이리스트' } }) }
        expect(digReasonParts(listCard)).toEqual([{ listId: 42, title: '새벽 감성 플레이리스트' }, ' 리스트에 함께 담긴 곡'])
        expect(digReasonText(listCard)).toBe('새벽 감성 플레이리스트 리스트에 함께 담긴 곡')
    })

    it('아티스트 시드의 대체 출처는 시드와 이어진 근거를 보여 줌', () => {
        const seedArtist = { name: '불고기디스코' }
        expect(digReasonText({ source: 'LABEL_MATE', reason: reason({ seedArtist, label: { name: 'EMA Recordings', kind: 'LABEL' } }) }))
            .toBe('불고기디스코와 같은 레이블(EMA Recordings)')
        expect(digReasonText({ source: 'LABEL_MATE', reason: reason({ seedArtist: { name: '세이수미' }, label: { name: 'POCLANOS', kind: 'DISTRIBUTOR' } }) }))
            .toBe('세이수미와 같은 유통사(POCLANOS)')
        expect(digReasonText({ source: 'FAN_RATING', reason: reason({ seedArtist, totalUserCount: 3 }) }))
            .toBe('불고기디스코를 좋아한 3명이 높게 평가한 곡')
        expect(digReasonText({ source: 'FAN_RATING', reason: reason({ seedArtist: { name: '까데호' }, totalUserCount: 1 }) }))
            .toBe('까데호를 좋아한 다른 회원이 높게 평가한 곡')
        expect(digReasonText({ source: 'GENRE_CATALOG', reason: reason({ seedArtist: { name: '소음발광' }, genreLabel: 'Korean Indie' }) }))
            .toBe('소음발광과 같은 장르(얼터너티브/인디)')
        expect(digReasonText({ source: 'GENRE_CATALOG', reason: reason({ genreLabel: '재즈' }) })).toBe('재즈 장르 곡')
        expect(digReasonText({ source: 'LABEL_MATE', reason: reason({ seedArtist }) })).toBe('')
    })

    it('내 취향의 국내 몫은 시드를 알게 된 경로도 함께 보여 줌', () => {
        const saved = { seedArtist: { name: '혁오' }, seedKind: 'DIG_SAVE' }
        const rated = { seedArtist: { name: '검정치마' }, seedKind: 'RATING', rating: 4.5 }
        const label = { name: '두루두루 아티스트 컴퍼니', kind: 'LABEL' }
        expect(digReasonText({ source: 'LABEL_MATE', reason: reason({ ...saved, label }) }))
            .toBe('디깅에서 담은 혁오와 같은 레이블(두루두루 아티스트 컴퍼니)')
        expect(digReasonText({ source: 'GENRE_CATALOG', reason: reason({ ...rated, genreLabel: '한국 록' }) }))
            .toBe('4.5점을 준 검정치마와 같은 장르(한국 록)')
        // 아티스트 화면에서 시작한 디깅은 이름만
        expect(digReasonText({ source: 'LABEL_MATE', reason: reason({ ...saved, seedKind: 'SEED', label }) }))
            .toBe('혁오와 같은 레이블(두루두루 아티스트 컴퍼니)')
    })

    it('하위 장르는 서버가 준 이름 그대로이고 인기곡이라고 하지 않음', () => {
        const seed = { seedArtist: { name: '검정치마' }, seedKind: 'RATING', rating: 4.5 }
        expect(digReasonText({ source: 'SUBGENRE_ARTIST', reason: reason({ ...seed, genreLabel: '한국 인디' }) }))
            .toBe('4.5점을 준 검정치마와 같은 하위 장르(한국 인디)')
        // 장르 묶음 이름으로 바뀌지 않음
        expect(digReasonText({ source: 'SUBGENRE_ARTIST', reason: reason({ ...seed, genreLabel: '하드 록' }) }))
            .toBe('4.5점을 준 검정치마와 같은 하위 장르(하드 록)')
        expect(digReasonText({ source: 'SUBGENRE_ARTIST', reason: reason({ genreLabel: '한국 인디' }) })).toBe('')
        expect(digReasonText({ source: 'SUBGENRE_ARTIST', reason: reason(seed) }, { weekly: true })).toBe('이번 주 디깅에 고른 곡')
    })

    it('장르 인기곡·장르 차트는 내 취향에서만 선호 장르라고 함', () => {
        const jazz = reason({ genreLabel: '재즈' })
        expect(digReasonText({ source: 'GENRE_TOP', reason: jazz })).toBe('선호 장르 재즈 인기곡')
        expect(digReasonText({ source: 'GENRE_CHART', reason: jazz })).toBe('선호 장르 재즈 차트 곡')
        expect(digReasonText({ source: 'GENRE_TOP', reason: jazz }, { picked: true })).toBe('재즈 인기곡')
        expect(digReasonText({ source: 'GENRE_CHART', reason: jazz }, { picked: true })).toBe('재즈 차트 곡')
        expect(digReasonText({ source: 'GENRE_TOP', reason: reason({}) }, { picked: true })).toBe('')
    })

    it('근거 재료가 없으면 지어내지 않고 빈 값', () => {
        expect(digReasonText({ source: 'SIMILAR_ARTIST', reason: reason({}) })).toBe('')
        expect(digReasonText({ source: 'LIST_NEIGHBOR', reason: reason({}) })).toBe('')
        expect(digReasonText({ source: 'CHART', reason: reason({}) })).toBe('지금 차트에 있는 곡')
    })
})
