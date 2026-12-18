import { describe, expect, it } from 'vitest'
import { loginMessage, loginPromptState } from './loginPrompt'
import { readResume } from './resumeRating'

describe('로그인 화면의 동작별 안내', () => {
    it('대상 이름의 받침에 맞춰 조사를 고름', () => {
        expect(loginMessage.like('이 곡')).toBe('로그인하면 이 곡에 좋아요를 남길 수 있습니다.')
        expect(loginMessage.addToList('이 앨범')).toBe('로그인하면 이 앨범을 리스트에 담을 수 있습니다.')
        expect(loginMessage.listenLater('이 아티스트')).toBe('로그인하면 이 아티스트를 나중에 듣기에 담을 수 있습니다.')
        expect(loginMessage.listen()).toBe('로그인하면 들은 날을 기록할 수 있습니다.')
        expect(loginMessage.follow('noonbit')).toBe('로그인하면 noonbit님을 팔로우할 수 있습니다.')
    })

    it('이어 할 평가는 별점이 있으면 점수까지, 없으면 평가만', () => {
        expect(loginMessage.resumeRating(4.5)).toBe('로그인하면 4.5점 평가를 이어서 할 수 있습니다.')
        expect(loginMessage.resumeRating(0)).toBe('로그인하면 평가를 이어서 할 수 있습니다.')
    })

    it('안내만 담고 이어 할 평가로 읽히지 않음', () => {
        const from = { pathname: '/songs/1001', search: '', hash: '' }
        const state = loginPromptState(from, { title: 'Yellow', cover: null }, loginMessage.like('이 곡'))

        expect(state.from).toBe(from)
        expect(state.resume).toBeUndefined()
        expect(state.prompt).toEqual({ title: 'Yellow', cover: null, message: '로그인하면 이 곡에 좋아요를 남길 수 있습니다.' })
        expect(readResume({ state, search: '' })).toBeNull()
    })
})
