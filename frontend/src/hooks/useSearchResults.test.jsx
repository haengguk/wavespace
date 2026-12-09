import { act, renderHook, waitFor } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import api from '../api/axios'
import { clearSearchResultsCache, useSearchResults } from './useSearchResults'

vi.mock('../api/axios', () => ({ default: { get: vi.fn() } }))

describe('useSearchResults', () => {
    beforeEach(() => {
        api.get.mockReset()
        clearSearchResultsCache()
    })

    it('모든 검색이 실패하면 error, retry는 같은 검색어를 다시 요청하고 그동안 stale', async () => {
        let fail = true
        api.get.mockImplementation((url, { params }) => {
            if (fail) return Promise.reject(new Error('Network Error'))
            if (url === '/api/songs/search') return Promise.resolve({ data: { content: [] } })
            return Promise.resolve({ data: params.type === 'song' ? [{ trackId: 1, trackName: 'Supernova', artistName: 'aespa' }] : [] })
        })
        const { result } = renderHook(() => useSearchResults('aespa'))

        await waitFor(() => expect(result.current.error).toBe(true))
        expect(result.current.stale).toBe(false)
        const firstCount = api.get.mock.calls.length

        fail = false
        act(() => result.current.retry())
        expect(result.current.stale).toBe(true)

        await waitFor(() => expect(result.current.songs).toHaveLength(1))
        expect(result.current.error).toBe(false)
        expect(api.get.mock.calls.length).toBe(firstCount * 2)
    })
})
