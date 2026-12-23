import { screen, waitFor, within } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import api from '../api/axios'
import { clearArtistPhotos } from '../hooks/useArtistPhotos'
import { renderWithProviders } from '../test/render'
import { addRecentSearch, readRecentSearches } from '../utils/recentSearches'
import SongsPage from './SongsPage'

vi.mock('../api/axios', () => ({ default: { get: vi.fn(), post: vi.fn(), delete: vi.fn() } }))

const TRACK = { trackId: 11, itunesTrackId: 11, trackName: 'Supernova', artistName: 'aespa', artistId: 7 }
const RECENT_SONG = { type: 'SONG', itunesId: 33, title: 'Ditto', artist: 'NewJeans', itunesArtistId: 9, reviewCount: 1, averageRating: 4 }

const networkError = () => Object.assign(new Error('Network Error'), { code: 'ERR_NETWORK' })
const searchCalls = () => api.get.mock.calls.filter(([url]) => url.startsWith('/api/music/search'))
const recentCalls = () => api.get.mock.calls.filter(([url]) => url.startsWith('/api/reviews/recent-subjects'))

// 주소별 응답. 값이 함수면 호출마다 새로 만듦
function mockApi(routes = {}) {
    const table = {
        '/api/music/search': () => Promise.resolve({ data: [TRACK] }),
        '/api/reviews/recent-subjects': () => Promise.resolve({ data: [RECENT_SONG] }),
        '/api/albums/popular': () => Promise.resolve({ data: [] }),
        ...routes,
    }
    api.get.mockImplementation((url) => {
        const key = Object.keys(table).find((prefix) => url.startsWith(prefix))
        return key ? table[key](url) : Promise.resolve({ data: [] })
    })
}

const renderSongs = (route = '/songs') => renderWithProviders(<SongsPage />, { route })

describe('SongsPage', () => {
    beforeEach(() => {
        api.get.mockReset()
        clearArtistPhotos()
    })

    it('검색이 실패하면 다시 시도로 같은 검색을 다시 보내 결과를 보임', async () => {
        let fail = true
        mockApi({ '/api/music/search': () => (fail ? Promise.reject(networkError()) : Promise.resolve({ data: [TRACK] })) })
        const { events } = renderSongs('/songs?q=aespa')

        expect(await screen.findByText('검색하지 못했습니다. 잠시 후 다시 시도해 주세요.')).toBeInTheDocument()
        fail = false
        await events.click(screen.getByRole('button', { name: '다시 시도' }))

        expect(await screen.findByRole('link', { name: 'Supernova' })).toBeInTheDocument()
        expect(searchCalls()).toHaveLength(2)
        expect(searchCalls()[1][0]).toBe(searchCalls()[0][0])
    })

    it('최근 평가된 곡을 불러오지 못하면 다시 시도로 다시 조회', async () => {
        let fail = true
        mockApi({ '/api/reviews/recent-subjects': () => (fail ? Promise.reject(networkError()) : Promise.resolve({ data: [RECENT_SONG] })) })
        const { events } = renderSongs()

        expect(await screen.findByText('최근 평가된 곡을 불러오지 못했습니다.')).toBeInTheDocument()
        fail = false
        await events.click(screen.getByRole('button', { name: '다시 시도' }))

        expect(await screen.findByRole('link', { name: 'Ditto' })).toBeInTheDocument()
        expect(recentCalls()).toHaveLength(2)
    })

    it('검색어가 바뀌면 이전 검색 요청을 취소하고, 취소된 응답은 오류로 보이지 않음', async () => {
        const pending = []
        mockApi({
            '/api/music/search': (url) => new Promise((resolve, reject) => {
                pending.push({ url, resolve, reject })
            }),
        })
        const { events } = renderSongs('/songs?q=aespa')
        await waitFor(() => expect(searchCalls()).toHaveLength(1))

        const input = screen.getByRole('searchbox', { name: '곡 제목 또는 아티스트 검색' })
        await events.clear(input)
        await events.type(input, 'iu{enter}')
        await waitFor(() => expect(searchCalls()).toHaveLength(2))

        const [first, second] = searchCalls()
        expect(first[1].signal.aborted).toBe(true)
        expect(second[1].signal.aborted).toBe(false)
        pending[0].reject(Object.assign(new Error('canceled'), { code: 'ERR_CANCELED', name: 'CanceledError' }))
        pending[1].resolve({ data: [TRACK] })

        expect(await screen.findByRole('link', { name: 'Supernova' })).toBeInTheDocument()
        expect(screen.queryByText('검색하지 못했습니다. 잠시 후 다시 시도해 주세요.')).not.toBeInTheDocument()
    })

    it('제목과 아티스트를 함께 찾으면 둘 다 맞는 곡이 첫 결과', async () => {
        const song = (trackId, trackName, artistName) => ({ trackId, itunesTrackId: trackId, trackName, artistName })
        mockApi({ '/api/music/search': () => Promise.resolve({ data: [song(1, 'Last Monday In May', 'Ward Davis'), song(2, 'LUSH', 'Monday Off With Bluesy')] }) })
        renderSongs('/songs?q=LUSH%20monday')

        const lush = await screen.findByRole('link', { name: 'LUSH' })
        const other = screen.getByRole('link', { name: 'Last Monday In May' })
        expect(lush.compareDocumentPosition(other) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
    })

    it('입력 중 디바운스 검색은 최근 검색에 남기지 않고 Enter 제출 때만 남김', async () => {
        mockApi()
        const { events } = renderSongs()

        const input = screen.getByRole('searchbox', { name: '곡 제목 또는 아티스트 검색' })
        await events.type(input, 'aespa')
        await waitFor(() => expect(searchCalls()).toHaveLength(1))
        expect(await screen.findByRole('link', { name: 'Supernova' })).toBeInTheDocument()
        expect(readRecentSearches()).toEqual([])

        await events.type(input, '{enter}')
        expect(readRecentSearches()).toEqual(['aespa'])
    })

    it('최근 검색 묶음은 보이는 제목으로 이름 붙인 그룹으로 읽힘', async () => {
        mockApi()
        addRecentSearch('aespa')
        renderSongs()

        const group = await screen.findByRole('group', { name: '최근 검색' })
        expect(within(group).getByRole('button', { name: 'aespa' })).toBeInTheDocument()
        expect(within(group).getByRole('button', { name: 'aespa 최근 검색에서 지우기' })).toBeInTheDocument()
    })

    it('주소로 들어온 검색어는 결과를 골랐을 때 최근 검색에 남김', async () => {
        mockApi()
        const { events, getLocation } = renderSongs('/songs?q=aespa')

        const result = await screen.findByRole('link', { name: 'Supernova' })
        expect(readRecentSearches()).toEqual([])

        await events.click(result)
        expect(readRecentSearches()).toEqual(['aespa'])
        expect(getLocation().pathname).toBe('/songs/11')
    })

    it('앨범·아티스트 탭도 검색 전에는 그 종류의 최근 평가를 보임', async () => {
        const album = { type: 'ALBUM', itunesId: 50, title: 'OK Computer', artist: 'Radiohead', itunesArtistId: 1, reviewCount: 2, averageRating: 4.5 }
        const artist = { type: 'ARTIST', itunesId: 1, title: 'Radiohead', artist: null, itunesArtistId: 1, reviewCount: 1, averageRating: 5 }
        mockApi({
            '/api/reviews/recent-subjects': (url) => Promise.resolve({ data: url.includes('type=ALBUM') ? [album] : url.includes('type=ARTIST') ? [artist] : [RECENT_SONG] }),
        })
        const { events } = renderSongs()
        expect(await screen.findByRole('link', { name: 'Ditto' })).toHaveAttribute('href', '/songs/33')

        await events.click(screen.getByRole('tab', { name: '앨범' }))
        expect(await screen.findByRole('heading', { name: '최근 평가된 앨범' })).toBeInTheDocument()
        expect(await screen.findByRole('link', { name: 'OK Computer' })).toHaveAttribute('href', '/albums/50')
        expect(screen.queryByRole('link', { name: 'Ditto' })).not.toBeInTheDocument()

        await events.click(screen.getByRole('tab', { name: '아티스트' }))
        expect(await screen.findByRole('heading', { name: '최근 평가된 아티스트' })).toBeInTheDocument()
        expect(await screen.findByRole('link', { name: 'Radiohead' })).toHaveAttribute('href', '/artists/Radiohead?id=1')
    })

    it('아티스트 검색 결과는 사진을 붙이고 번호가 든 주소로 이음. 곡 검색에서는 사진을 묻지 않음', async () => {
        mockApi({
            '/api/artists/photos': () => Promise.resolve({ data: [{ itunesArtistId: 7, image: { source: 'FANART', url: 'https://assets.fanart.tv/fanart/a.jpg' } }] }),
        })
        const { events } = renderSongs('/songs?q=aespa')
        await screen.findByRole('link', { name: 'Supernova' })
        const photoCalls = () => api.get.mock.calls.filter(([url]) => url === '/api/artists/photos')
        expect(photoCalls()).toHaveLength(0)

        await events.click(screen.getByRole('tab', { name: '아티스트' }))
        const link = await screen.findByRole('link', { name: 'aespa' })
        expect(link).toHaveAttribute('href', '/artists/aespa?id=7')
        await waitFor(() => expect(link.closest('li').querySelector('img')).toHaveAttribute('src', 'https://assets.fanart.tv/preview/a.jpg'))
        expect(photoCalls()[0][1].params).toEqual({ ids: '7' })
    })

    it('햄버거 메뉴를 쓰는 폭에서는 제목 아래에 순위·새 앨범·리뷰·리스트·공연 바로가기를 두고, 검색 중에도 자리를 지킴', async () => {
        mockApi()
        const { events } = renderSongs()

        const nav = screen.getByRole('navigation', { name: '음악 바로가기' })
        expect(nav).toHaveClass('lg:hidden')
        const links = within(nav).getAllByRole('link')
        expect(links.map((link) => [link.textContent, link.getAttribute('href')]))
            .toEqual([['순위', '/rankings'], ['새 앨범', '/new-releases'], ['리뷰', '/reviews'], ['리스트', '/lists'], ['공연', '/concerts']])
        links.forEach((link) => {
            expect(link).toHaveClass('h-9', 'rounded-full', 'bg-mb-surface-2', 'before:-inset-y-1')
            expect(link).not.toHaveAttribute('aria-current')
        })
        expect(screen.getByRole('heading', { level: 1 }).compareDocumentPosition(nav)).toBe(Node.DOCUMENT_POSITION_FOLLOWING)
        expect(nav.compareDocumentPosition(screen.getByRole('tablist', { name: '검색 대상' }))).toBe(Node.DOCUMENT_POSITION_FOLLOWING)

        await events.type(screen.getByRole('searchbox', { name: '곡 제목 또는 아티스트 검색' }), 'aespa{enter}')
        expect(await screen.findByRole('link', { name: 'Supernova' })).toBeInTheDocument()
        expect(screen.getByRole('navigation', { name: '음악 바로가기' })).toBe(nav)
    })

    it('인기 앨범은 있을 때만 최근 평가 위에 선반으로 보임', async () => {
        mockApi({ '/api/albums/popular': () => Promise.resolve({ data: [{ itunesCollectionId: 1, title: '앨범 1', artist: '가수', reviewCount: 0 }] }) })
        const { unmount } = renderSongs('/songs?type=album')
        expect(await screen.findByRole('heading', { name: '인기 앨범' })).toBeInTheDocument()
        expect(await screen.findByRole('link', { name: '앨범 1' })).toBeInTheDocument()
        unmount()

        mockApi()
        renderSongs('/songs?type=album')
        expect(await screen.findByRole('link', { name: 'Ditto' })).toBeInTheDocument()
        expect(screen.queryByRole('heading', { name: '인기 앨범' })).not.toBeInTheDocument()
    })
})
