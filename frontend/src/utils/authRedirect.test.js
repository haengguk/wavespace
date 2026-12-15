import { describe, expect, it } from 'vitest'
import { afterLoginPath, isPendingAllowedPath } from './authRedirect'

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

describe('isPendingAllowedPath', () => {
    it('인증 링크·대기 화면·약관·처리방침만 허용', () => {
        expect(['/verify-email', '/verify-email/pending', '/terms', '/privacy'].every(isPendingAllowedPath)).toBe(true)
        expect(['/', '/welcome/1', '/reviews', '/profile'].some(isPendingAllowedPath)).toBe(false)
    })
})
