import { act, renderHook } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import useToggleQueue from './useToggleQueue'

const setup = () => {
    const { result } = renderHook(() => useToggleQueue())
    const show = vi.fn()
    const requests = []
    const send = vi.fn(() => new Promise((resolve, reject) => { requests.push({ resolve, reject }) }))
    return { press: (key = 'a', on = false) => result.current(key, { on, show, send }), show, send, requests }
}
const flush = () => act(async () => {})

describe('useToggleQueue', () => {
    it('다른 항목은 앞 응답을 기다리지 않고 바로 보냄', () => {
        const { press, send } = setup()
        press('a')
        press('b')
        expect(send).toHaveBeenCalledTimes(2)
    })

    it('실패해도 그 사이 다시 눌러 저장된 상태와 같아졌으면 되돌릴 것이 없음', async () => {
        const { press, show, requests } = setup()
        const first = press()
        press()
        requests[0].reject(new Error('Network Error'))
        await flush()

        expect(show.mock.calls).toEqual([[true], [false]])
        expect(await first).toMatchObject({ on: false, reverted: false })
    })

    it('이어 보낸 요청이 실패하면 마지막으로 저장된 상태로 되돌림', async () => {
        const { press, show, requests } = setup()
        const first = press()
        press()
        requests[0].resolve()
        await flush()
        requests[1].reject(new Error('Network Error'))
        await flush()

        expect(show.mock.calls).toEqual([[true], [false], [true]])
        expect(await first).toMatchObject({ on: true, reverted: true })
    })

    it('다른 기기에서 먼저 바꿔 두어 서버가 반대 상태를 알리면 그 상태를 따르고 다시 보내지 않음', async () => {
        const { press, show, send, requests } = setup()
        const first = press()
        requests[0].resolve(false)
        await flush()

        expect(show.mock.calls).toEqual([[true], [false]])
        expect(send).toHaveBeenCalledTimes(1)
        expect(await first).toEqual({ on: false })
    })
})
