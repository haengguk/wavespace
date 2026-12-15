import { renderHook, waitFor } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import api from '../api/axios'
import { logError } from '../utils/logError'
import { useKeptResult } from './useKeptResult'

vi.mock('../api/axios', () => ({ default: { get: vi.fn() } }))
vi.mock('../utils/logError', () => ({ logError: vi.fn() }))

const canceled = () => Object.assign(new Error('canceled'), { code: 'ERR_CANCELED', name: 'CanceledError' })

describe('useKeptResult', () => {
    beforeEach(() => {
        api.get.mockReset()
        logError.mockReset()
    })

    it('조건이 바뀌면 이전 요청을 취소하고, 취소된 응답은 오류로 남기지 않음', async () => {
        const pending = []
        api.get.mockImplementation((url, config) => new Promise((resolve, reject) => pending.push({ url, config, resolve, reject })))
        const { result, rerender } = renderHook(({ url }) => useKeptResult(url, '실패'), { initialProps: { url: '/api/concerts?page=0' } })

        rerender({ url: '/api/concerts?page=1' })
        expect(pending[0].config.signal.aborted).toBe(true)
        expect(pending[1].config.signal.aborted).toBe(false)

        pending[0].reject(canceled())
        pending[1].resolve({ data: { content: ['둘째'] } })

        await waitFor(() => expect(result.current.data).toEqual({ content: ['둘째'] }))
        expect(result.current.error).toBe(false)
        expect(logError).not.toHaveBeenCalled()
    })

    it('화면을 떠나면 진행 중인 요청 취소', () => {
        api.get.mockImplementation(() => new Promise(() => {}))
        const { unmount } = renderHook(() => useKeptResult('/api/users?q=a', '실패'))

        unmount()
        expect(api.get.mock.calls[0][1].signal.aborted).toBe(true)
    })
})
