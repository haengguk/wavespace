import { afterEach, describe, expect, it } from 'vitest'
import { clearReauthSection, isReauthRequired, readReauthSection, reauthErrorMessage, reauthResultOf } from './reauth'

describe('reauth', () => {
    afterEach(() => sessionStorage.clear())

    it('돌아온 결과는 ok와 mismatch만 그대로 두고 나머지는 실패로 봄', () => {
        expect(reauthResultOf('ok')).toBe('ok')
        expect(reauthResultOf('mismatch')).toBe('mismatch')
        expect(reauthResultOf('failed')).toBe('failed')
        expect(reauthResultOf('<script>')).toBe('failed')
        expect(reauthResultOf(null)).toBeNull()
    })

    it('떠나기 전 칸은 알려진 값만 읽고 지울 수 있음', () => {
        sessionStorage.setItem('wavespace.reauthSection', 'email')
        expect(readReauthSection()).toBe('email')

        clearReauthSection()
        expect(readReauthSection()).toBeNull()

        sessionStorage.setItem('wavespace.reauthSection', 'admin')
        expect(readReauthSection()).toBeNull()
    })

    it('재인증이 필요하다는 응답만 구분함', () => {
        expect(isReauthRequired({ response: { status: 403, data: { code: 'REAUTH_REQUIRED' } } })).toBe(true)
        expect(isReauthRequired({ response: { status: 403, data: { code: 'FORBIDDEN' } } })).toBe(false)
        expect(isReauthRequired({ response: { status: 400, data: { code: 'REAUTH_REQUIRED' } } })).toBe(false)
        expect(isReauthRequired(undefined)).toBe(false)
    })

    it('다른 계정으로 확인한 경우와 그 밖의 실패를 다르게 안내함', () => {
        expect(reauthErrorMessage('mismatch')).toContain('다른 소셜 계정')
        expect(reauthErrorMessage('failed')).toBe('본인 확인을 마치지 못했습니다. 잠시 후 다시 시도해 주세요.')
    })
})
