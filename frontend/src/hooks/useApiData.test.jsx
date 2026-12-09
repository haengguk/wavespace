import { act, renderHook, waitFor } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import api from '../api/axios'
import { useApiData } from './useApiData'

vi.mock('../api/axios', () => ({ default: { get: vi.fn() } }))
vi.mock('../utils/logError', () => ({ logError: vi.fn() }))

describe('useApiData', () => {
    beforeEach(() => {
        api.get.mockReset()
    })

    it('실패한 응답의 상태 코드를 errorStatus로 주고, 응답이 없으면 null', async () => {
        api.get.mockRejectedValueOnce(Object.assign(new Error('Not Found'), { response: { status: 404 } }))
        const { result } = renderHook(() => useApiData('/api/albums/1'))
        await waitFor(() => expect(result.current.state).toBe('error'))
        expect(result.current.errorStatus).toBe(404)

        api.get.mockRejectedValueOnce(Object.assign(new Error('Network Error'), { code: 'ERR_NETWORK' }))
        act(() => result.current.retry())
        expect(result.current.errorStatus).toBe(null)
        await waitFor(() => expect(result.current.state).toBe('error'))
        expect(result.current.errorStatus).toBe(null)
    })
})
