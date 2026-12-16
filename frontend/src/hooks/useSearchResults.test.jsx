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

    it('끝 글자가 미완성 한글이면 음절이 완성될 때까지 요청을 보류하고 그동안 stale', () => {
        vi.useFakeTimers()
        api.get.mockImplementation(() => new Promise(() => {}))
        const { result, rerender } = renderHook(({ query }) => useSearchResults(query), { initialProps: { query: 'ㄴ' } })

        act(() => { vi.advanceTimersByTime(1000) })
        expect(api.get).not.toHaveBeenCalled()
        expect(result.current.stale).toBe(true)

        rerender({ query: '뉴' })
        act(() => { vi.advanceTimersByTime(100) })
        rerender({ query: '뉴ㅈ' })
        act(() => { vi.advanceTimersByTime(1000) })
        expect(api.get).not.toHaveBeenCalled()
        expect(result.current.stale).toBe(true)

        rerender({ query: '뉴진' })
        act(() => { vi.advanceTimersByTime(250) })
        expect(api.get).toHaveBeenCalled()
        expect(api.get.mock.calls.every(([, { params }]) => (params.title ?? params.term) === '뉴진')).toBe(true)
    })

    describe('이름이 같은 아티스트', () => {
        const respond = (artists) => api.get.mockImplementation((url, { params }) => {
            if (url === '/api/artists/search') return artists()
            if (url === '/api/songs/search') return Promise.resolve({ data: { content: [] } })
            return Promise.resolve({ data: params.type === 'song' ? [{ trackId: 1, trackName: 'Through the Night', artistName: 'IU' }] : [] })
        })

        it('켠 곳에서만 요청하고 찾은 아티스트를 namedArtist로 돌려줌', async () => {
            respond(() => Promise.resolve({ data: [{ name: 'IU', itunesArtistId: 409076743 }] }))
            const { result, rerender } = renderHook(({ artist }) => useSearchResults('아이유', { artist }), { initialProps: { artist: false } })
            await waitFor(() => expect(result.current.songs).toHaveLength(1))
            expect(result.current.namedArtist).toBeNull()
            expect(api.get.mock.calls.some(([url]) => url === '/api/artists/search')).toBe(false)

            rerender({ artist: true })
            await waitFor(() => expect(result.current.namedArtist).toEqual({ name: 'IU', itunesArtistId: 409076743 }))
            expect(api.get).toHaveBeenCalledWith('/api/artists/search', expect.objectContaining({ params: { q: '아이유' } }))
        })

        it('이 조회만 실패하면 나머지 결과는 그대로 보이고 다음 검색에서 다시 요청', async () => {
            respond(() => Promise.reject(new Error('Network Error')))
            const first = renderHook(() => useSearchResults('아이유', { artist: true }))
            await waitFor(() => expect(first.result.current.songs).toHaveLength(1))
            expect(first.result.current).toMatchObject({ error: false, namedArtist: null })
            first.unmount()

            respond(() => Promise.resolve({ data: [{ name: 'IU', itunesArtistId: 409076743 }] }))
            const second = renderHook(() => useSearchResults('아이유', { artist: true }))
            await waitFor(() => expect(second.result.current.namedArtist?.name).toBe('IU'))
        })
    })
})
