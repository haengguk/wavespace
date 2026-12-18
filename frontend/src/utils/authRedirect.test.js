import { describe, expect, it } from 'vitest'
import { afterLoginPath, afterLoginState, isPendingAllowedPath } from './authRedirect'

describe('afterLoginPath', () => {
    it('이메일 인증 대기가 온보딩보다 먼저', () => {
        expect(afterLoginPath({ emailVerificationPending: true, onboardingCompleted: false }, '/reviews'))
            .toBe('/verify-email/pending')
    })

    it('인증을 마쳤고 온보딩 전이면 온보딩 첫 단계', () => {
        expect(afterLoginPath({ emailVerificationPending: false, onboardingCompleted: false }, '/reviews'))
            .toBe('/welcome/1')
    })

    it('둘 다 마쳤으면 원래 가려던 곳', () => {
        expect(afterLoginPath({ emailVerificationPending: false, onboardingCompleted: true }, '/reviews'))
            .toBe('/reviews')
        expect(afterLoginPath({ onboardingCompleted: true })).toBe('/')
    })
})

describe('afterLoginState', () => {
    it('온보딩으로 먼저 보낼 때만 원래 가려던 곳을 함께 넘김', () => {
        expect(afterLoginState('/welcome/1', '/songs/7?rate=4')).toEqual({ returnTo: '/songs/7?rate=4' })
        expect(afterLoginState('/welcome/1')).toBeUndefined()
        expect(afterLoginState('/reviews', '/reviews')).toBeUndefined()
        expect(afterLoginState('/verify-email/pending', '/reviews')).toBeUndefined()
    })

    it('가려던 곳이 온보딩 안이면 넘기지 않음', () => {
        expect(afterLoginState('/welcome/1', '/welcome/3')).toBeUndefined()
    })
})

describe('isPendingAllowedPath', () => {
    it('인증 링크·대기 화면·약관·처리방침만 허용', () => {
        expect(['/verify-email', '/verify-email/pending', '/terms', '/privacy'].every(isPendingAllowedPath)).toBe(true)
        expect(['/', '/welcome/1', '/reviews', '/profile'].some(isPendingAllowedPath)).toBe(false)
    })
})
