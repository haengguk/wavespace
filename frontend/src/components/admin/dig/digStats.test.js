import { describe, expect, it } from 'vitest'
import { sourceItems } from './digStats'

const row = (source, total, saved, seedGroup = null, users = 1) => ({ source, seedGroup, total, saved, users })
const names = (items) => items.map((item) => [item.label, item.detail].filter(Boolean).join(' · '))

describe('sourceItems', () => {
    it('판단 많은 다섯 곳을 그대로, 나머지는 기타로 합치고 10건부터 비율을 둔다', () => {
        const items = sourceItems([
            row('CHART', 30, 12, null, 5),
            row('FRIEND_RATING', 9, 3, null, 2),
            row('SIMILAR_ARTIST', 8, 1, 'ETC'),
            row('GENRE_TOP', 7, 0),
            row('TASTE_NEIGHBOR', 7, 2),
            row('FAN_RATING', 6, 1),
            row('NEW_SOURCE', 5, 4),
        ])

        expect(names(items)).toEqual(['차트', '친구 평가', '비슷한 아티스트 · 구분 없음', '장르 인기곡', '취향 이웃', '기타'])
        expect(items[0]).toMatchObject({ count: 12, of: 30, ratio: 0.4, note: '5명' })
        expect(items[1]).toMatchObject({ ratio: null, note: '2명' })
        // 출처끼리 같은 사람이 겹칠 수 있어 합친 줄에는 인원을 적지 않음
        expect(items[5]).toEqual({ key: 'OTHER', label: '기타', count: 5, of: 11, ratio: 5 / 11 })
    })

    it('다섯 곳 이하면 기타가 없고 모르는 출처는 코드 그대로 적는다', () => {
        expect(sourceItems([row('NEW_SOURCE', 1, 1)])).toEqual([
            { key: 'NEW_SOURCE', label: 'NEW_SOURCE', count: 1, of: 1, ratio: null, note: '1명' },
        ])
    })

    it('나뉜 비슷한 아티스트는 합친 판단 수로 한 곳만 차지해 다른 출처를 밀어내지 않고, 정한 순서로 붙어 나온다', () => {
        const items = sourceItems([
            row('CHART', 30, 12),
            row('SIMILAR_ARTIST', 18, 6, 'RATED'),
            row('FRIEND_RATING', 16, 3),
            row('SIMILAR_ARTIST', 12, 6, 'SAVED'),
            row('GENRE_TOP', 11, 0),
            row('TASTE_NEIGHBOR', 9, 2),
            row('SIMILAR_ARTIST', 4, 1, 'ETC'),
            row('FAN_RATING', 3, 1),
        ])

        expect(names(items)).toEqual([
            '비슷한 아티스트 · 담기에서', '비슷한 아티스트 · 평가·최애 등에서', '비슷한 아티스트 · 구분 없음',
            '차트', '친구 평가', '장르 인기곡', '취향 이웃', '기타',
        ])
        expect(new Set(items.map((item) => item.key)).size).toBe(items.length)
        expect(items[0]).toMatchObject({ key: 'SIMILAR_ARTIST:SAVED', count: 6, of: 12, ratio: 0.5 })
        expect(items.at(-1)).toMatchObject({ count: 1, of: 3 })
    })

    it('견주는 출처는 다섯 곳 안에 없어도 다섯째를 빼지 않고 따로 더한다', () => {
        const items = sourceItems([
            row('CHART', 30, 12),
            row('FRIEND_RATING', 20, 3),
            row('GENRE_TOP', 15, 0),
            row('TASTE_NEIGHBOR', 12, 2),
            row('KNOWN_ARTIST', 11, 1),
            row('FAN_RATING', 8, 2),
            row('SUBGENRE_ARTIST', 5, 2),
            row('SIMILAR_ARTIST', 4, 1, 'SAVED'),
            row('SIMILAR_OF_SIMILAR', 3, 1),
            row('GENRE_CATALOG', 2, 1, 'ETC'),
            row('LABEL_MATE', 2, 0, 'SAVED'),
            row('GENRE_CATALOG', 1, 0, 'SAVED'),
        ])

        expect(names(items)).toEqual(['차트', '친구 평가', '장르 인기곡', '취향 이웃', '아는 아티스트', '같은 하위 장르',
            '비슷한 아티스트 · 담기에서', '한 다리 건넌 아티스트', '같은 장르 · 담기에서', '같은 장르 · 구분 없음', '같은 레이블 · 담기에서', '기타'])
        expect(items.at(-1)).toMatchObject({ key: 'OTHER', count: 2, of: 8 })
    })

    it('판단이 없는 줄은 빠진다', () => {
        const items = sourceItems([row('SIMILAR_ARTIST', 3, 1, 'RATED'), row('SIMILAR_ARTIST', 0, 0, 'SAVED'), row('CHART', 0, 0)])

        expect(names(items)).toEqual(['비슷한 아티스트 · 평가·최애 등에서'])
    })
})
