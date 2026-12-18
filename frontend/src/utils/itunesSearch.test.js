import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import api from '../api/axios'
import { representativeTracks, resetItunesDirect, searchItunesAlbums, searchItunesArtists, searchItunesSongs } from './itunesSearch'

vi.mock('../api/axios', () => ({ default: { get: vi.fn() } }))

const track = (trackId, trackName, extra = {}) => ({ kind: 'song', trackId, trackName, artistName: 'IU', ...extra })
const reply = (results) => Promise.resolve({ ok: true, json: () => Promise.resolve({ results }) })
const urls = () => api.get.mock.calls.map(([url]) => url)
// 취소 신호가 올 때까지 답하지 않는 요청
const untilAborted = (_, options) => new Promise((_resolve, reject) => {
    options.signal.addEventListener('abort', () => reject(new DOMException('Aborted', 'AbortError')))
})

describe('itunesSearch', () => {
    let signal

    beforeEach(() => {
        resetItunesDirect()
        signal = new AbortController().signal
        api.get.mockReset()
        api.get.mockImplementation((url) => Promise.resolve({ data: url === '/api/music/ratings' ? { songs: [], albums: [] } : [] }))
        vi.stubGlobal('fetch', vi.fn(() => reply([])))
    })

    afterEach(() => vi.unstubAllGlobals())

    it('브라우저에서 iTunes에 바로 물어보고 로그인 정보는 보내지 않으며, 리뷰 통계만 우리 서버에서 받아 붙임', async () => {
        fetch.mockReturnValue(reply([track(1, 'Through the Night'), track(2, 'Lilac')]))
        api.get.mockResolvedValue({ data: { songs: [{ itunesId: 2, reviewCount: 3, averageRating: 4.5 }], albums: [] } })

        const songs = await searchItunesSongs('아이유 밤편지', signal)

        const [address, options] = fetch.mock.calls[0]
        const url = new URL(address)
        expect(url.origin + url.pathname).toBe('https://itunes.apple.com/search')
        expect(Object.fromEntries(url.searchParams)).toEqual({ media: 'music', entity: 'song', attribute: 'songTerm', limit: '50', term: '아이유 밤편지' })
        expect(options).toMatchObject({ credentials: 'omit', referrerPolicy: 'no-referrer' })
        expect(options.headers).toBeUndefined()
        expect(urls()).toEqual(['/api/music/ratings'])
        expect(api.get.mock.calls[0][1].params).toEqual({ trackIds: '1,2' })
        expect(songs.map((song) => [song.trackId, song.reviewCount ?? 0])).toEqual([[1, 0], [2, 3]])
    })

    it('앨범은 앨범 번호로 통계를 받고, 통계를 못 받아도 결과는 그대로', async () => {
        fetch.mockReturnValue(reply([{ collectionId: 50, collectionName: 'Palette' }]))
        api.get.mockRejectedValue(new Error('Network Error'))

        expect(await searchItunesAlbums('palette', signal)).toEqual([{ collectionId: 50, collectionName: 'Palette' }])
        expect(api.get.mock.calls[0][1].params).toEqual({ collectionIds: '50' })
    })

    it('아티스트는 이름과 ID만 남김', async () => {
        fetch.mockReturnValue(reply([{ artistId: 7, artistName: 'Beenzino', primaryGenreName: 'K-Pop' }, { artistName: 'ID 없음' }]))

        expect(await searchItunesArtists('빈지노', signal)).toEqual([{ name: 'Beenzino', itunesArtistId: 7 }])
        expect(api.get).not.toHaveBeenCalled()
    })

    it('아이폰처럼 연결이 막히면 서버로 찾고 10분 동안은 바로 서버로 요청', async () => {
        vi.useFakeTimers()
        fetch.mockRejectedValue(new TypeError('Load failed'))
        api.get.mockResolvedValue({ data: [{ name: 'Beenzino', itunesArtistId: 7 }] })

        expect(await searchItunesArtists('빈지노', signal)).toEqual([{ name: 'Beenzino', itunesArtistId: 7 }])
        await searchItunesSongs('빈지노', signal)
        await searchItunesAlbums('빈지노', signal)

        expect(fetch).toHaveBeenCalledTimes(1)
        expect(api.get.mock.calls.map(([url, { params }]) => [url, params])).toEqual([
            ['/api/music/artists', { term: '빈지노' }],
            ['/api/music/search', { term: '빈지노', type: 'song' }],
            ['/api/music/search', { term: '빈지노', type: 'album' }],
        ])

        vi.advanceTimersByTime(10 * 60 * 1000)
        await searchItunesSongs('빈지노', signal)
        expect(fetch).toHaveBeenCalledTimes(2)
    })

    it('iTunes가 이 검색만 거절하면 그때만 서버로 요청', async () => {
        fetch.mockReturnValueOnce(Promise.resolve({ ok: false, status: 403 }))

        await searchItunesSongs('aespa', signal)
        expect(urls()).toEqual(['/api/music/search'])
        await searchItunesSongs('supernova', signal)
        expect(fetch).toHaveBeenCalledTimes(2)
    })

    it('3초 안에 답이 없으면 서버로 요청', async () => {
        vi.useFakeTimers()
        fetch.mockImplementation(untilAborted)

        const search = searchItunesSongs('aespa', signal)
        await vi.advanceTimersByTimeAsync(3000)
        await search

        expect(urls()).toEqual(['/api/music/search'])
    })

    it('검색어가 바뀌어 취소한 요청은 막힌 것으로 보지 않음', async () => {
        const controller = new AbortController()
        fetch.mockImplementationOnce(untilAborted)

        const search = searchItunesSongs('aes', controller.signal)
        controller.abort()
        await search
        await searchItunesSongs('aespa', signal)

        expect(fetch).toHaveBeenCalledTimes(2)
    })

    it('같은 곡은 리뷰가 달린 것, 정규 음반, 싱글, 컴필레이션 순으로 하나만 두고 뮤직비디오는 뺌', () => {
        const ids = (tracks) => representativeTracks(tracks).map((item) => item.trackId)

        expect(ids([
            track(1, 'Lilac', { collectionArtistName: 'Various Artists' }),
            track(2, 'Blueming'),
            track(3, 'LILAC', { collectionName: 'Lilac - Single' }),
            track(4, 'Lilac', { collectionName: 'LILAC' }),
            track(5, 'Lilac', { kind: 'music-video' }),
        ])).toEqual([4, 2])
        expect(ids([track(1, 'Lilac', { trackExplicitness: 'cleaned' }), track(2, 'Lilac')])).toEqual([2])
        expect(ids([track(1, 'Lilac'), track(2, 'Lilac', { collectionName: 'Lilac - Single', reviewCount: 1 })])).toEqual([2])
        expect(ids([track(1, null), track(2, null)])).toEqual([1, 2])
    })
})
