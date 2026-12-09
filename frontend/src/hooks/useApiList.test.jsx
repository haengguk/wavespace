import { renderHook, waitFor } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import api from '../api/axios'
import { logError } from '../utils/logError'
import { useApiList } from './useApiList'

vi.mock('../api/axios', () => ({ default: { get: vi.fn() } }))
vi.mock('../utils/logError', () => ({ logError: vi.fn() }))

const canceled = () => Object.assign(new Error('canceled'), { code: 'ERR_CANCELED', name: 'CanceledError' })

describe('useApiList', () => {
    beforeEach(() => {
        api.get.mockReset()
        logError.mockReset()
    })

    it('주소가 바뀌면 이전 요청을 취소하고 취소된 응답은 오류로 보지 않음', async () => {
        const pending = []
        api.get.mockImplementation((url, config) => new Promise((resolve, reject) => pending.push({ config, resolve, reject })))
        const { result, rerender } = renderHook(({ url }) => useApiList(url), { initialProps: { url: '/api/lists?a' } })

        rerender({ url: '/api/lists?b' })
        expect(pending[0].config.signal.aborted).toBe(true)

        pending[0].reject(canceled())
        pending[1].resolve({ data: { content: [{ id: 2 }] } })

        await waitFor(() => expect(result.current.state).toBe('ready'))
        expect(result.current.items).toEqual([{ id: 2 }])
        expect(logError).not.toHaveBeenCalled()
    })

    it('취소 전에 도착한 이전 응답도 반영하지 않음', async () => {
        const pending = []
        api.get.mockImplementation((url, config) => new Promise((resolve) => pending.push({ config, resolve })))
        const { result, rerender } = renderHook(({ url }) => useApiList(url), { initialProps: { url: '/api/lists?a' } })

        rerender({ url: '/api/lists?b' })
        pending[0].resolve({ data: [{ id: 1 }] })
        pending[1].resolve({ data: [{ id: 2 }] })

        await waitFor(() => expect(result.current.state).toBe('ready'))
        expect(result.current.items).toEqual([{ id: 2 }])
    })
})
