import { describe, expect, it } from 'vitest'
import { rateLoginState, readResume, returnPath, returnState, withoutResume } from './resumeRating'

const from = { pathname: '/songs/1001', search: '?tab=reviews', hash: '', state: { backLabel: '순위' } }

describe('로그인 뒤 이어 갈 평가', () => {
    it('앱 안의 이동은 원래 state에 별점을 더해 돌려줌', () => {
        const { from: origin, resume } = rateLoginState(from, { title: 'Yellow', cover: null }, 3.5)

        expect(origin).toBe(from)
        expect(resume).toEqual({ title: 'Yellow', cover: null, rating: 3.5 })
        expect(returnState(origin, resume)).toEqual({ backLabel: '순위', resumeRating: 3.5 })
    })

    it('페이지를 떠나는 길은 돌아올 주소의 쿼리로 전달', () => {
        const path = returnPath('/artists/%EC%95%84%EC%9D%B4%EC%9C%A0?id=55', { rating: 4.5 })

        expect(path).toBe('/artists/%EC%95%84%EC%9D%B4%EC%9C%A0?id=55&rate=4.5')
        expect(readResume({ search: '?id=55&rate=4.5' })).toBe(4.5)
    })

    it('이어 갈 것이 없으면 null, 별점 없이 창만이거나 잘못된 별점이면 0', () => {
        expect(readResume({ state: null, search: '?tab=reviews' })).toBeNull()
        expect(readResume({ state: { resumeRating: 0 }, search: '' })).toBe(0)
        expect(readResume({ search: '?rate=9' })).toBe(0)
        expect(readResume({ search: '?rate=3.2' })).toBe(0)
        expect(readResume({ search: '?rate=abc' })).toBe(0)
    })

    it('쓴 뒤에는 주소와 state에서 그 값만 뺌', () => {
        expect(withoutResume({ ...from, search: '?tab=reviews&rate=4', state: { backLabel: '순위', resumeRating: 4 } })).toEqual({
            to: { pathname: '/songs/1001', search: 'tab=reviews', hash: '' },
            state: { backLabel: '순위' },
        })
    })
})
