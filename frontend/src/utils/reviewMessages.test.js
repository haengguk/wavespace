import { describe, expect, it } from 'vitest'
import { quickRatedMessage, reviewDeletedMessage, reviewSavedMessage } from './reviewMessages'

describe('reviewMessages', () => {
    it('글이 있으면 리뷰, 별점만이면 평가로 저장 알림', () => {
        expect(reviewSavedMessage({ withText: true })).toBe('리뷰를 등록했습니다.')
        expect(reviewSavedMessage({ withText: false })).toBe('평가를 등록했습니다.')
        expect(reviewSavedMessage({ edited: true, withText: true })).toBe('리뷰를 수정했습니다.')
        expect(reviewSavedMessage({ edited: true })).toBe('평가를 수정했습니다.')
    })

    it('들은 기록을 함께 남기면 등록·저장 뒤에 이어 씀', () => {
        expect(reviewSavedMessage({ listened: true, withText: true })).toBe('리뷰를 등록하고 들은 기록에 남겼습니다.')
        expect(reviewSavedMessage({ edited: true, listened: true })).toBe('평가를 저장하고 들은 기록에 남겼습니다.')
    })

    it('나중에 듣기에서 빠졌을 때만 뒤에 덧붙임', () => {
        expect(reviewSavedMessage({ removed: true })).toBe('평가를 등록했습니다. 나중에 듣기에서도 뺐습니다.')
        expect(reviewSavedMessage({ listened: true, removed: true })).toBe('평가를 등록하고 들은 기록에 남겼습니다. 나중에 듣기에서도 뺐습니다.')
        expect(quickRatedMessage(4.5, true)).toBe('4.5점으로 평가했습니다. 나중에 듣기에서도 뺐습니다.')
        expect(quickRatedMessage(4, false)).toBe('4점으로 평가했습니다.')
    })

    it('삭제 알림도 글 유무로 나눔', () => {
        expect(reviewDeletedMessage(true)).toBe('리뷰를 삭제했습니다.')
        expect(reviewDeletedMessage(false)).toBe('평가를 삭제했습니다.')
    })
})
