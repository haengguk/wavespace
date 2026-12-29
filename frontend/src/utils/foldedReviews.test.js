import { describe, expect, it } from 'vitest'
import { foldedReviewsUrl, withoutFeatured } from './foldedReviews'

const review = (id, userId, moreReviews = null) => ({ id, userId, moreReviews })
const more = { date: '2026-12-30', count: 4, afterReviewId: 7, items: [] }

describe('foldedReviewsUrl', () => {
    it('이미 보인 글보다 먼저 쓴 그날의 리뷰만 받는 주소', () => {
        expect(foldedReviewsUrl(3, more)).toBe('/api/reviews/folded?actorId=3&date=2026-12-30&after=7')
    })
})

describe('withoutFeatured', () => {
    it('크게 실은 리뷰만 빼고, 없거나 이 쪽에 없으면 그대로', () => {
        const reviews = [review(9, 1), review(8, 2)]
        expect(withoutFeatured(reviews, { id: 9, userId: 1 })).toEqual([review(8, 2)])
        expect(withoutFeatured(reviews, { id: 5, userId: 1 })).toBe(reviews)
        expect(withoutFeatured(reviews, null)).toBe(reviews)
    })

    it('접힌 묶음이 달린 리뷰를 크게 실으면 묶음은 같은 사람의 바로 앞 리뷰로 옮김', () => {
        const reviews = [review(10, 1), review(9, 1), review(8, 2), review(7, 1, more), review(6, 2)]
        expect(withoutFeatured(reviews, { id: 7, userId: 1 })).toEqual([review(10, 1), review(9, 1, more), review(8, 2), review(6, 2)])
    })

    it('옮길 앞 리뷰가 이 쪽에 없으면 묶음이 사라지지 않도록 빼지 않음', () => {
        const reviews = [review(8, 2), review(7, 1, more)]
        expect(withoutFeatured(reviews, { id: 7, userId: 1 })).toBe(reviews)
    })
})
