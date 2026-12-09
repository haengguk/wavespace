import { renderHook, waitFor } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import api from '../api/axios'
import { logError } from '../utils/logError'
import { useRetainedData } from './useRetainedData'

vi.mock('../api/axios', () => ({ default: { get: vi.fn() } }))
vi.mock('../utils/logError', () => ({ logError: vi.fn() }))

const canceled = () => Object.assign(new Error('canceled'), { code: 'ERR_CANCELED', name: 'CanceledError' })

describe('useRetainedData', () => {
    beforeEach(() => {
        api.get.mockReset()
        logError.mockReset()
    })

    it('주소가 바뀌면 이전 요청을 취소하고 이전 결과는 새 응답까지 유지', async () => {
        api.get.mockResolvedValueOnce({ data: ['첫째'] })
        const { result, rerender } = renderHook(({ url }) => useRetainedData(url, '실패'), { initialProps: { url: '/api/rankings?page=0' } })
        await waitFor(() => expect(result.current.data).toEqual(['첫째']))

        const pending = []
        api.get.mockImplementation((url, config) => new Promise((resolve, reject) => pending.push({ config, resolve, reject })))
        rerender({ url: '/api/rankings?page=1' })
        rerender({ url: '/api/rankings?page=2' })

        expect(pending[0].config.signal.aborted).toBe(true)
        expect(result.current.busy).toBe(true)
        expect(result.current.data).toEqual(['첫째'])

        pending[0].reject(canceled())
        pending[1].resolve({ data: ['셋째'] })
        await waitFor(() => expect(result.current.data).toEqual(['셋째']))
        expect(result.current.error).toBe(false)
        expect(logError).not.toHaveBeenCalled()
    })

    it('실패하면 상태 코드를 남기고 403은 forbidden', async () => {
        api.get.mockRejectedValueOnce(Object.assign(new Error('Forbidden'), { response: { status: 403 } }))
        const { result } = renderHook(() => useRetainedData('/api/admin/users', '실패'))

        await waitFor(() => expect(result.current.error).toBe(true))
        expect(result.current.forbidden).toBe(true)
        expect(result.current.errorStatus).toBe(403)
    })
})
