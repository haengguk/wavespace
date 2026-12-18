import { describe, expect, it } from 'vitest'
import { reviewExcerpt } from './reviewExcerpt'

describe('reviewExcerpt', () => {
    it('제목이 있으면 제목을 앞세우고 본문은 한 줄로 이어 붙임', () => {
        expect(reviewExcerpt({ headline: ' 밤에 듣는 앨범 ', comment: '첫 문단\n\n둘째 문단' }))
            .toEqual({ title: '밤에 듣는 앨범', body: '첫 문단 둘째 문단', long: false })
    })

    it('제목이 없으면 본문이 제목 자리로 올라가고 되풀이하지 않음', () => {
        expect(reviewExcerpt({ headline: '', comment: '첫 소절에서 끝났다.' })).toEqual({ title: '첫 소절에서 끝났다.', body: '', long: false })
        expect(reviewExcerpt({ headline: '좋다', comment: '좋다' }).body).toBe('')
    })

    it('제목 없이 길게 쓴 본문은 제목 크기로 키우지 않도록 표시', () => {
        expect(reviewExcerpt({ comment: '가'.repeat(61) }).long).toBe(true)
        expect(reviewExcerpt({ headline: '제목', comment: '가'.repeat(61) }).long).toBe(false)
    })
})
