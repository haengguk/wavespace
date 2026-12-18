import { act, renderHook, waitFor } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import api from '../api/axios'
import { resetItunesDirect } from '../utils/itunesSearch'
import { clearSearchResultsCache, useSearchResults } from './useSearchResults'

vi.mock('../api/axios', () => ({ default: { get: vi.fn() } }))

describe('useSearchResults', () => {
    beforeEach(() => {
        api.get.mockReset()
        clearSearchResultsCache()
        resetItunesDirect()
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

    describe('묶음마다 도착하는 대로', () => {
        // 요청마다 원하는 때에 답하도록 나눠 쥠. 이름은 검색 종류(song·album)나 주소
        const hold = () => {
            const waiting = {}
            api.get.mockImplementation((url, { params }) => new Promise((resolve, reject) => {
                waiting[params.type ?? url] = {
                    resolve: (data) => act(async () => resolve({ data })),
                    reject: () => act(async () => reject(new Error('Network Error'))),
                }
            }))
            return waiting
        }
        const TRACKS = [
            { trackId: 1, trackName: 'Always Awake', artistName: 'Beenzino', artistId: 7 },
            { trackId: 2, trackName: 'Nike Shoes', artistName: 'Beenzino', artistId: 7 },
        ]
        const BEENZINO = { name: 'Beenzino', itunesArtistId: 7 }
        const start = async (query, waiting) => {
            const { result } = renderHook(() => useSearchResults(query, { artist: true, people: 3 }))
            await waitFor(() => expect(waiting.album).toBeDefined())
            return result
        }

        it('서비스가 아는 한글 이름은 곡을 기다리지 않고 바로 주고, 곡은 앨범·회원을 기다리지 않음', async () => {
            const waiting = hold()
            const result = await start('빈지노', waiting)
            expect(result.current.stale).toBe(true)

            await waiting['/api/artists/search'].resolve([BEENZINO])
            expect(result.current).toMatchObject({ stale: false, namedArtist: BEENZINO, songs: [], loading: { songs: true } })

            await waiting['/api/songs/search'].resolve({ content: [] })
            await waiting.song.resolve(TRACKS)
            expect(result.current.songs).toHaveLength(2)
            expect(result.current.loading).toEqual({ songs: false, albums: true, people: true, lists: false })

            await waiting.album.resolve([])
            await waiting['/api/users/search'].resolve([])
            expect(result.current.loading).toEqual({ songs: false, albums: false, people: false, lists: false })
            expect(waiting['/api/music/artists']).toBeUndefined()
        })

        it('서비스가 모르는 한글 이름은 iTunes 아티스트 검색으로 찾고, 그때까지 곡도 함께 기다림', async () => {
            const waiting = hold()
            const result = await start('빈지노', waiting)

            await waiting['/api/songs/search'].resolve({ content: [] })
            await waiting.song.resolve(TRACKS)
            await waiting['/api/artists/search'].resolve([])
            expect(result.current.stale).toBe(true)

            await waitFor(() => expect(waiting['/api/music/artists']).toBeDefined())
            await waiting['/api/music/artists'].resolve([BEENZINO])
            expect(result.current).toMatchObject({ stale: false, namedArtist: BEENZINO, loading: { albums: true } })
            expect(result.current.songs).toHaveLength(2)
        })

        it('이름이 같은 아티스트가 없으면 가장 잘 맞는 결과를 고르도록 앨범까지 기다리고, 회원은 기다리지 않음', async () => {
            const waiting = hold()
            const result = await start('karma police', waiting)

            await waiting['/api/artists/search'].resolve([])
            await waiting['/api/songs/search'].resolve({ content: [] })
            await waiting.song.resolve([{ trackId: 3, trackName: 'Karma Police', artistName: 'Radiohead' }])
            expect(result.current.stale).toBe(true)

            await waiting.album.resolve([])
            expect(result.current).toMatchObject({ stale: false, loading: { songs: false, albums: false, people: true } })
            expect(waiting['/api/music/artists']).toBeUndefined()
        })

        it('iTunes 곡 검색만 실패하면 songsError로 알리고 서비스 곡은 그대로 두며 저장하지 않음', async () => {
            const waiting = hold()
            const { result, unmount } = renderHook(() => useSearchResults('karma'))
            await waitFor(() => expect(waiting.album).toBeDefined())
            await waiting['/api/songs/search'].resolve({ content: [{ id: 1, title: 'Karma Police', artist: 'Radiohead', reviewCount: 2 }] })
            await waiting.song.reject()
            await waiting.album.resolve([])

            expect(result.current).toMatchObject({ error: false, songsError: true, albumsError: false })
            expect(result.current.songs.map((song) => song.key)).toEqual(['s1'])
            unmount()

            const calls = api.get.mock.calls.length
            renderHook(() => useSearchResults('karma'))
            await waitFor(() => expect(api.get.mock.calls.length).toBeGreaterThan(calls))
        })

        it('albumLimit이 0이면 앨범을 찾지 않음', async () => {
            const waiting = hold()
            renderHook(() => useSearchResults('karma', { albumLimit: 0 }))
            await waitFor(() => expect(waiting.song).toBeDefined())

            expect(waiting.album).toBeUndefined()
        })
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
