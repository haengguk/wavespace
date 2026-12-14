import { describe, expect, it } from 'vitest'
import { describeChange, limitStatus, shareText } from './chartFormat'
import { categoryTone, ordinalTone } from './vizColors'

describe('describeChange', () => {
    it('이전 값이 10 미만이면 차이 개수', () => {
        expect(describeChange({ value: 6, previous: 0, unit: '명' })).toEqual({ direction: 1, amount: '6명', spoken: '6명 늘어남' })
    })

    it('이전 값이 10 이상이면 백분율', () => {
        expect(describeChange({ value: 88, previous: 100 })).toMatchObject({ direction: -1, amount: '12%', spoken: '12% 줄어듦' })
    })

    it('1% 미만 변화는 0%로 뭉개지 않음', () => {
        expect(describeChange({ value: 1003, previous: 1000 }).amount).toBe('1% 미만')
    })

    it('같으면 방향 없음, 비교할 값이 없으면 null', () => {
        expect(describeChange({ value: 3, previous: 3 })).toMatchObject({ direction: 0, amount: '같음' })
        expect(describeChange({ value: 3, previous: null })).toBeNull()
    })
})

describe('shareText', () => {
    it('합계 10 미만은 n/N, 이상은 백분율', () => {
        expect(shareText(2, 5)).toBe('2/5')
        expect(shareText(9, 18)).toBe('50%')
    })
})

describe('limitStatus', () => {
    it('80% 이상은 경고, 100% 이상은 위험', () => {
        expect(limitStatus(79, 100)).toBe('ok')
        expect(limitStatus(82, 100)).toBe('warn')
        expect(limitStatus(100, 100)).toBe('danger')
        expect(limitStatus(5, 0)).toBe('ok')
    })
})

describe('vizColors', () => {
    it('범주 색은 5개까지만, 넘으면 기타로 접도록 오류', () => {
        expect(categoryTone(0).fill).toBe('var(--mb-viz-1)')
        expect(() => categoryTone(5)).toThrow(RangeError)
    })

    it('순서 램프의 가장 밝은 단계만 검정 글자', () => {
        expect(ordinalTone(0).ink).toBe('#ffffff')
        expect(ordinalTone(3).ink).toBe('var(--mb-ink)')
        expect(ordinalTone(9)).toBe(ordinalTone(3))
    })
})
