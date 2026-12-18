import { act, screen, waitFor, within } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import api from '../../api/axios'
import { PlayerContext } from '../../context/playerState'
import { useSearchResults } from '../../hooks/useSearchResults'
import { setReducedMotion } from '../../test/browserMocks'
import { renderWithProviders } from '../../test/render'
import { logError } from '../../utils/logError'
import QuickReviewDialog from './QuickReviewDialog'

vi.mock('../../api/axios', () => ({ default: { get: vi.fn(), post: vi.fn(), put: vi.fn() } }))
vi.mock('../../hooks/useSearchResults', () => ({ useSearchResults: vi.fn() }))
vi.mock('../../utils/logError', () => ({ logError: vi.fn() }))

const EMPTY = { albums: [], songs: [], loading: { songs: false, albums: false, people: false, lists: false }, error: false, stale: false }
const USER = { id: 1, username: 'me' }

const song = (id, title) => ({ type: 'SONG', itunesId: id, songId: id + 1000, title, artist: '가수', imageUrl: null, releaseYear: 2015 })
const album = (id, title) => ({ ...song(id, title), type: 'ALBUM', songId: null })
const listen = (target, reviewId = null) => ({ id: target.itunesId, listenedOn: '2026-12-10', target, reviewId })
const later = (target) => ({ target, addedAt: '2026-12-10T10:00:00' })

// 주소 앞부분마다 응답. Error를 넣으면 실패
const serve = (routes) => api.get.mockImplementation((url) => {
    const key = Object.keys(routes).find((path) => url.startsWith(path))
    const body = key && routes[key]
    return body && !(body instanceof Error) ? Promise.resolve({ data: body }) : Promise.reject(body ?? new Error(`unexpected ${url}`))
})
const LISTENS = '/api/users/1/listens'
const LATER = '/api/users/1/listen-later'
const POPULAR = '/api/songs/popular'
const requested = () => api.get.mock.calls.map(([url]) => url.split('?')[0])

const open = (props = {}) => renderWithProviders(<QuickReviewDialog onClose={() => {}} {...props} />, { user: USER })

describe('QuickReviewDialog', () => {
    beforeEach(() => {
        setReducedMotion(true)
        useSearchResults.mockReset()
        useSearchResults.mockReturnValue(EMPTY)
        api.get.mockReset()
        serve({ [LISTENS]: { content: [] }, [LATER]: { content: [] }, [POPULAR]: { content: [] } })
    })

    it('검색이 실패하면 결과 개수 대신 실패를 낭독', async () => {
        useSearchResults.mockReturnValue({ ...EMPTY, error: true })
        const { events } = open()

        await events.type(screen.getByRole('searchbox', { name: '곡, 앨범 검색' }), 'aespa')

        expect(screen.getByText('검색하지 못했습니다')).toHaveAttribute('role', 'status')
        expect(screen.queryByText(/앨범 0개/)).toBeNull()
        expect(screen.getByRole('alert')).toHaveTextContent('검색하지 못했습니다. 잠시 후 다시 시도해 주세요.')
    })

    it('검색 결과는 곡을 앨범보다 먼저 보이고, 앨범 검색만 실패하면 알림', async () => {
        const song = { key: 's-1', itunesId: '11', title: 'Supernova', artist: 'aespa', cover: null }
        useSearchResults.mockReturnValue({ ...EMPTY, songs: [song], albums: [{ key: 'c-1', itunesId: '1', title: 'Armageddon', sub: 'aespa', cover: null }] })
        const { events, unmount } = open()
        await events.type(screen.getByRole('searchbox', { name: '곡, 앨범 검색' }), 'aespa')
        expect(screen.getAllByRole('heading', { level: 3 }).map((heading) => heading.textContent)).toEqual(['곡', '앨범'])
        unmount()

        useSearchResults.mockReturnValue({ ...EMPTY, songs: [song], albumsError: true })
        const failed = open()
        await failed.events.type(screen.getByRole('searchbox', { name: '곡, 앨범 검색' }), 'aespa')
        expect(screen.getByRole('alert')).toHaveTextContent('앨범을 불러오지 못했습니다. 잠시 후 다시 시도해 주세요.')
    })

    it('검색어를 입력하면 공용 지우기 단추가 나오고, 누르면 비우고 입력칸으로 초점 복귀', async () => {
        const { events } = open()
        const input = screen.getByRole('searchbox', { name: '곡, 앨범 검색' })
        expect(screen.queryByRole('button', { name: '입력 지우기' })).toBeNull()

        await events.type(input, 'zzz')
        await events.click(screen.getByRole('button', { name: '입력 지우기' }))

        expect(input).toHaveValue('')
        expect(input).toHaveFocus()
        expect(screen.queryByRole('button', { name: '입력 지우기' })).toBeNull()
    })

    it('맞는 결과가 없으면 없다고 낭독', async () => {
        const { events } = open()

        await events.type(screen.getByRole('searchbox', { name: '곡, 앨범 검색' }), 'zzz')

        expect(screen.getByText('맞는 결과가 없습니다')).toHaveAttribute('role', 'status')
    })
})

describe('QuickReviewDialog 검색 전 목록', () => {
    beforeEach(() => {
        setReducedMotion(true)
        useSearchResults.mockReset()
        useSearchResults.mockReturnValue(EMPTY)
        api.get.mockReset()
        logError.mockReset()
    })

    // 응답 시점을 테스트가 정하는 조회. 취소하면 axios처럼 거절
    const deferAll = () => {
        const settle = {}
        api.get.mockImplementation((url, { signal }) => new Promise((resolve, reject) => {
            settle[url.split('?')[0]] = { resolve: (content) => resolve({ data: { content } }), reject }
            signal.addEventListener('abort', () => reject(Object.assign(new Error('canceled'), { code: 'ERR_CANCELED' })))
        }))
        return settle
    }
    const signalOf = (path) => api.get.mock.calls.find(([url]) => url.startsWith(path))[1].signal
    const popularSong = { id: 50, itunesTrackId: 500, title: '인기', artist: '가수', imageUrl: null }

    const rows = async (title) => {
        const group = await screen.findByRole('region', { name: title })
        return within(group).getAllByRole('listitem').map((row) => row.textContent)
    }

    it('최근 들은 것 가운데 평가하지 않은 곡·앨범을 겹치지 않게 다섯 개까지 보임', async () => {
        serve({
            [LISTENS]: {
                content: [
                    listen(song(1, '하나')), listen(song(1, '하나')), listen(album(2, '평가한 앨범'), 9),
                    listen(album(3, '셋')), listen(song(4, '넷')), listen(song(5, '다섯')), listen(song(6, '여섯')), listen(song(7, '일곱')),
                ],
            },
        })
        open()

        expect(await rows('최근 들은 곡·앨범')).toEqual(['하나곡 · 가수', '셋앨범 · 가수', '넷곡 · 가수', '다섯곡 · 가수', '여섯곡 · 가수'])
        expect(screen.queryByRole('link')).toBeNull()
    })

    it('세 묶음을 함께 요청하고, 앞 묶음에 결과가 있으면 뒤를 기다리지 않고 남은 요청을 취소', async () => {
        const settle = deferAll()
        open()
        expect(requested()).toEqual([LISTENS, LATER, POPULAR])

        settle[LISTENS].resolve([listen(song(1, '하나'))])
        expect(await rows('최근 들은 곡·앨범')).toEqual(['하나곡 · 가수'])
        expect(signalOf(LATER).aborted).toBe(true)
        expect(signalOf(POPULAR).aborted).toBe(true)
        expect(logError).not.toHaveBeenCalled()
    })

    it('뒤 묶음이 먼저 와도 앞 묶음이 정해질 때까지 골격을 두고 한 번만 그림', async () => {
        const settle = deferAll()
        open()

        await act(async () => settle[POPULAR].resolve([popularSong]))
        await act(async () => settle[LATER].reject(new Error('Network Error')))
        expect(screen.queryByRole('listitem')).toBeNull()
        expect(document.querySelector('[aria-busy="true"]')).not.toBeNull()

        await act(async () => settle[LISTENS].resolve([listen(song(1, '하나'))]))
        expect(await rows('최근 들은 곡·앨범')).toEqual(['하나곡 · 가수'])
        expect(screen.queryByRole('region', { name: '지금 인기 곡' })).toBeNull()
        // 쓰지 않은 묶음의 실패는 기록하지 않음
        expect(logError).not.toHaveBeenCalled()
    })

    it('받는 중에 창이 사라지면 세 요청을 모두 취소하고 기록을 남기지 않음', async () => {
        deferAll()
        const { unmount } = open()
        unmount()
        await act(async () => {})

        for (const path of [LISTENS, LATER, POPULAR]) expect(signalOf(path).aborted).toBe(true)
        expect(logError).not.toHaveBeenCalled()
    })

    it('들은 기록이 모두 평가한 것이면 나중에 듣기에서 아티스트를 빼고 보임', async () => {
        serve({
            [LISTENS]: { content: [listen(song(1, '평가한 곡'), 9)] },
            [LATER]: { content: [later({ ...song(8, '가수'), type: 'ARTIST', songId: null }), later(album(9, '담은 앨범'))] },
        })
        open()

        expect(await rows('나중에 듣기에 담은 곡·앨범')).toEqual(['담은 앨범앨범 · 가수'])
    })

    it('앞 묶음이 실패하거나 비면 조용히 평가하지 않은 인기 곡으로', async () => {
        serve({
            [LISTENS]: new Error('Network Error'),
            [LATER]: { content: [] },
            [POPULAR]: { content: [popularSong] },
        })
        open()

        expect(await rows('지금 인기 곡')).toEqual(['인기곡 · 가수'])
        expect(api.get.mock.calls.at(-1)[0]).toContain('excludeReviewed=true')
        expect(logError).toHaveBeenCalledTimes(1)
        expect(logError).toHaveBeenCalledWith(expect.stringContaining('최근 들은 곡·앨범'), expect.any(Error))
        expect(screen.queryByRole('alert')).toBeNull()
    })

    it('모두 실패하면 골격도 거두고 검색칸만 남김', async () => {
        serve({})
        open()

        await waitFor(() => expect(requested()).toHaveLength(3))
        await waitFor(() => expect(document.querySelector('[aria-busy="true"]')).toBeNull())
        expect(screen.queryByRole('listitem')).toBeNull()
        expect(screen.queryByRole('alert')).toBeNull()
        expect(screen.getByRole('searchbox', { name: '곡, 앨범 검색' })).toBeInTheDocument()
    })

    it('입력하면 감추고, 지우거나 평가 창에서 돌아오면 다시 요청하지 않고 되돌림', async () => {
        serve({ [LISTENS]: { content: [listen(song(1, '하나'))] }, '/api/songs/1001/status': { myReview: null, listenCount: 1 } })
        const { events } = open()
        await rows('최근 들은 곡·앨범')

        await events.type(screen.getByRole('searchbox', { name: '곡, 앨범 검색' }), 'zzz')
        expect(screen.queryByRole('region', { name: '최근 들은 곡·앨범' })).toBeNull()
        await events.click(screen.getByRole('button', { name: '입력 지우기' }))
        expect(await rows('최근 들은 곡·앨범')).toHaveLength(1)

        await events.click(screen.getByRole('button', { name: /^하나/ }))
        expect(await screen.findByRole('dialog', { name: '평가 남기기' })).toBeInTheDocument()
        await events.click(screen.getByRole('button', { name: /다른 음악/ }))
        expect(await rows('최근 들은 곡·앨범')).toHaveLength(1)
        expect(requested().filter((url) => url === LISTENS)).toHaveLength(1)
    })

    it('나중에 듣기에 남아 있는 이미 평가한 앨범은 수정으로 엶', async () => {
        serve({
            [LISTENS]: { content: [] },
            [LATER]: { content: [later(album(9, '담은 앨범'))] },
            '/api/albums/9/status': { myReview: { id: 3, rating: 4 }, listenCount: 0 },
        })
        const { events } = open()

        await events.click(await screen.findByRole('button', { name: /^담은 앨범/ }))
        expect(await screen.findByRole('dialog', { name: '평가 수정' })).toHaveTextContent('가수 · 앨범 · 2015')
    })
})

describe('QuickReviewDialog 지금 보거나 듣는 것', () => {
    const SONG = { id: 1001, itunesTrackId: 1, title: '보는 곡', artist: '가수', album: '앨범', imageUrl: null, releaseYear: 2015 }
    const ALBUM = { itunesCollectionId: 9, title: '보는 앨범', artist: '가수', imageUrl: null, releaseYear: 2015 }
    const TRACK = { id: '1', title: '듣는 곡', artist: '가수', cover: null, previewUrl: 'https://example.test/1.m4a', to: '/songs/1' }

    beforeEach(() => {
        setReducedMotion(true)
        useSearchResults.mockReset()
        useSearchResults.mockReturnValue(EMPTY)
        api.get.mockReset()
    })

    const openAt = (route, current = null) => renderWithProviders(
        <PlayerContext.Provider value={{ current }}>
            <QuickReviewDialog onClose={() => {}} />
        </PlayerContext.Provider>,
        { user: USER, route },
    )
    const groups = () => screen.getAllByRole('region').map((group) => [
        group.getAttribute('aria-label'),
        ...within(group).getAllByRole('listitem').map((row) => row.textContent),
    ])
    const settled = () => waitFor(() => expect(document.querySelector('[aria-busy="true"]')).toBeNull())

    it('곡 화면에서는 그 곡을 맨 위에 보이고 아래 목록에서는 같은 곡을 빼며, 누르면 바로 별점 단계로', async () => {
        serve({
            '/api/songs/itunes/1': SONG,
            [LISTENS]: { content: [listen(song(1, '보는 곡')), listen(song(2, '둘')), listen(album(1, '번호만 같은 앨범'))] },
            '/api/songs/1001/status': { myReview: null, listenCount: 0 },
        })
        const { events } = openAt('/songs/1?tab=reviews', TRACK)
        await settled()

        expect(groups()).toEqual([
            ['지금 보는 곡', '보는 곡곡 · 가수'],
            ['최근 들은 곡·앨범', '둘곡 · 가수', '번호만 같은 앨범앨범 · 가수'],
        ])
        expect(screen.getByText('지금 보는 곡 보는 곡, 최근 들은 곡·앨범 2개')).toHaveAttribute('role', 'status')

        await events.click(screen.getByRole('button', { name: /^보는 곡/ }))
        expect(await screen.findByRole('dialog', { name: '평가 남기기' })).toHaveTextContent('가수 · 곡')
        await events.click(screen.getByRole('button', { name: /다른 음악/ }))
        expect(groups()).toHaveLength(2)
        expect(requested().filter((url) => url === '/api/songs/itunes/1')).toHaveLength(1)
    })

    it('앨범 화면에서는 그 앨범을 보이고, 이미 평가했으면 수정으로 엶', async () => {
        serve({ '/api/albums/9/status': { myReview: { id: 3, rating: 4 }, listenCount: 0 }, '/api/albums/9': ALBUM })
        const { events } = openAt('/albums/9')
        await settled()

        expect(groups()).toEqual([['지금 보는 앨범', '보는 앨범앨범 · 가수']])
        await events.click(screen.getByRole('button', { name: /^보는 앨범/ }))
        expect(await screen.findByRole('dialog', { name: '평가 수정' })).toHaveTextContent('가수 · 앨범 · 2015')
    })

    it('다른 화면에서는 플레이어에 올라 있는 곡을 조회 없이 보이고, 고르면 저장된 곡인지 확인', async () => {
        serve({
            [LISTENS]: { content: [listen(song(1, '듣는 곡')), listen(song(2, '둘'))] },
            '/api/songs/itunes/1': SONG,
            '/api/songs/1001/status': { myReview: { id: 5, rating: 3 }, listenCount: 2 },
        })
        const { events } = openAt('/community', TRACK)
        expect(groups()).toEqual([['지금 듣는 곡', '듣는 곡곡 · 가수']])
        await settled()
        expect(groups()).toEqual([['지금 듣는 곡', '듣는 곡곡 · 가수'], ['최근 들은 곡·앨범', '둘곡 · 가수']])
        expect(requested()).toEqual([LISTENS, LATER, POPULAR])

        await events.click(screen.getByRole('button', { name: /^듣는 곡/ }))
        expect(await screen.findByRole('dialog', { name: '평가 수정' })).toBeInTheDocument()
    })

    it('받는 동안 자리를 지키고, 실패하면 그 줄만 숨긴 채 목록은 그대로 둠', async () => {
        let fail
        serve({ [LISTENS]: { content: [listen(song(1, '보는 곡')), listen(song(2, '둘'))] } })
        const serveRest = api.get.getMockImplementation()
        api.get.mockImplementation((url) => (url === '/api/songs/itunes/1'
            ? new Promise((_, reject) => { fail = reject })
            : serveRest(url)))
        openAt('/songs/1', TRACK)

        expect(await screen.findByText('둘')).toBeInTheDocument()
        expect(screen.getByText('지금 보는 곡')).toBeInTheDocument()
        // 곧 위에 나올 곡이라 받는 동안에도 아래에 겹쳐 보이지 않음
        expect(screen.queryByText('보는 곡')).toBeNull()

        fail(new Error('Network Error'))
        await settled()
        expect(screen.queryByText('지금 보는 곡')).toBeNull()
        expect(groups()).toEqual([['최근 들은 곡·앨범', '보는 곡곡 · 가수', '둘곡 · 가수']])
        expect(screen.queryByRole('alert')).toBeNull()
    })

    it('저장된 곡 번호로 된 옛 주소는 곡 상세처럼 한 번 더 찾음', async () => {
        serve({
            '/api/songs/itunes/1001': Object.assign(new Error('not found'), { response: { status: 404 } }),
            '/api/songs/1001': SONG,
            [LISTENS]: { content: [listen(song(1, '보는 곡'))] },
            [LATER]: { content: [] },
            [POPULAR]: { content: [] },
        })
        openAt('/songs/1001')
        await settled()
        expect(groups()).toEqual([['지금 보는 곡', '보는 곡곡 · 가수']])
    })

    it('아티스트·목록 화면에서 듣는 곡도 없으면 예전처럼 목록만', async () => {
        for (const route of ['/artists/Radiohead', '/songs', '/reviews/1']) {
            serve({ [LISTENS]: { content: [listen(song(2, '둘'))] } })
            const { unmount } = openAt(route)
            await settled()
            expect(groups()).toEqual([['최근 들은 곡·앨범', '둘곡 · 가수']])
            unmount()
        }
    })
})
