import { describe, expect, it, vi } from 'vitest'

// 시작 시점 값을 모듈에 고정하므로 테스트마다 새로 불러옴
const loadModule = async () => {
    vi.resetModules()
    return import('./sessionHint')
}

describe('sessionHint', () => {
    it('기록이 없는 첫 방문은 세션을 기대하지 않음', async () => {
        const { expectsSession } = await loadModule()
        expect(expectsSession()).toBe(false)
    })

    it('직전에 로그인으로 확인됐으면 기대하고, 비로그인으로 확인됐으면 기대하지 않음', async () => {
        let hint = await loadModule()
        hint.rememberSessionStatus('authenticated')
        hint = await loadModule()
        expect(hint.expectsSession()).toBe(true)

        hint.rememberSessionStatus('anonymous')
        hint = await loadModule()
        expect(hint.expectsSession()).toBe(false)
    })

    it('확인 중·연결 실패는 직전 기록을 바꾸지 않음', async () => {
        let hint = await loadModule()
        hint.rememberSessionStatus('authenticated')
        hint.rememberSessionStatus('loading')
        hint.rememberSessionStatus('offline')
        hint = await loadModule()
        expect(hint.expectsSession()).toBe(true)
    })

    it('기록 전 버전에서 로그인 사용자만 남기던 값이 있으면 기대', async () => {
        localStorage.setItem('wavespace_home_tab', 'all')
        const { expectsSession } = await loadModule()
        expect(expectsSession()).toBe(true)
    })

    it('그 값이 있어도 비로그인 확인 기록이 우선', async () => {
        localStorage.setItem('wavespace_home_tab', 'all')
        localStorage.setItem('wavespace_session_hint', 'out')
        const { expectsSession } = await loadModule()
        expect(expectsSession()).toBe(false)
    })

    it('이번 방문의 판단은 시작 시점 값으로 고정', async () => {
        const { expectsSession, rememberSessionStatus } = await loadModule()
        expect(expectsSession()).toBe(false)

        rememberSessionStatus('authenticated')
        expect(expectsSession()).toBe(false)
    })

    it('저장소를 못 쓰면 첫 방문처럼 처리', async () => {
        const getItem = vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => { throw new Error('blocked') })
        vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => { throw new Error('blocked') })
        const { expectsSession, rememberSessionStatus } = await loadModule()

        expect(() => rememberSessionStatus('authenticated')).not.toThrow()
        expect(expectsSession()).toBe(false)
        expect(getItem).toHaveBeenCalled()
    })
})
