import { describe, expect, it } from 'vitest'
import { sourceItems } from './digStats'

describe('sourceItems', () => {
    it('판단 많은 다섯 곳을 그대로, 나머지는 기타로 합치고 10건부터 비율을 둔다', () => {
        const sources = [
            { source: 'CHART', total: 30, saved: 12 },
            { source: 'FRIEND_RATING', total: 9, saved: 3 },
            { source: 'SIMILAR_ARTIST', total: 8, saved: 1 },
            { source: 'GENRE_TOP', total: 4, saved: 0 },
            { source: 'TASTE_NEIGHBOR', total: 3, saved: 2 },
            { source: 'LABEL_MATE', total: 6, saved: 1 },
            { source: 'NEW_SOURCE', total: 5, saved: 4 },
        ]

        const items = sourceItems(sources)

        expect(items.map((item) => item.label)).toEqual(['차트', '친구 평가', '비슷한 아티스트', '장르 인기곡', '취향 이웃', '기타'])
        expect(items[0]).toMatchObject({ count: 12, of: 30, ratio: 0.4 })
        expect(items[1].ratio).toBeNull()
        expect(items[5]).toMatchObject({ key: 'OTHER', count: 5, of: 11, ratio: 5 / 11 })
    })

    it('다섯 곳 이하면 기타가 없고 모르는 출처는 코드 그대로 적는다', () => {
        expect(sourceItems([{ source: 'NEW_SOURCE', total: 1, saved: 1 }])).toEqual([
            { key: 'NEW_SOURCE', label: 'NEW_SOURCE', count: 1, of: 1, ratio: null },
        ])
    })
})
