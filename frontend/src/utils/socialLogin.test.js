import { describe, expect, it } from 'vitest'
import { socialStartUrl } from './socialLogin'

describe('socialStartUrl', () => {
    it('로그인은 돌아갈 경로를 붙임', () => {
        expect(socialStartUrl('google', { redirect: '/songs/1' }))
            .toMatch(/\/api\/auth\/oauth2\/authorization\/google\?redirect=%2Fsongs%2F1$/)
    })

    it('계정 연결은 의도만 붙이고 티켓은 주소에 싣지 않음', () => {
        const url = socialStartUrl('kakao', { intent: 'link', redirect: '/profile' })

        expect(url).toMatch(/\/api\/auth\/oauth2\/authorization\/kakao\?intent=link$/)
        expect(url).not.toContain('link=')
    })

    it('붙일 값이 없으면 쿼리 없이 시작', () => {
        expect(socialStartUrl('naver')).toMatch(/\/api\/auth\/oauth2\/authorization\/naver$/)
    })
})
