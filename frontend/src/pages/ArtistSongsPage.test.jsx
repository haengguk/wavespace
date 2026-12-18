import { screen, waitFor, within } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import api from '../api/axios'
import { PlayerContext } from '../context/playerState'
import { setMediaMatches } from '../test/browserMocks'
import { renderWithProviders } from '../test/render'
import ArtistSongsPage from './ArtistSongsPage'

vi.mock('../api/axios', () => ({ default: { get: vi.fn(), post: vi.fn(), put: vi.fn(), delete: vi.fn() } }))

const song = (index, rest = {}) => ({
    id: null, itunesTrackId: 100 + index, title: `곡 ${index}`, artist: '가수', album: '첫 앨범', itunesCollectionId: 1,
    imageUrl: null, genre: 'Pop', releaseYear: 2000 + index, durationMs: 251738, previewUrl: `https://example.test/${index}.m4a`,
    averageRating: 0, reviewCount: 0, ...rest,
})
const RATED = song(2, { id: 12, title: '평가된 곡', album: '둘째 앨범', itunesCollectionId: 2, averageRating: 4.5, reviewCount: 2 })
const SONGS = [song(1), RATED, song(3)]

const mockSongs = (songs, rest = {}, routes = {}) => api.get.mockImplementation((url) => {
    const path = url.split('?')[0]
    if (path === '/api/artists/123/songs') return Promise.resolve({ data: { itunesArtistId: 123, artistName: 'Gasu', songs, partial: false, ...rest } })
    if (routes[path]) return routes[path]()
    return Promise.reject(new Error(`unexpected ${url}`))
})

const renderPage = (query = '', options = {}) => {
    const route = { pathname: '/artists/123/songs', search: query, ...options.location }
    return renderWithProviders(options.ui ?? <ArtistSongsPage />, { path: '/artists/:artistId/songs', ...options, route })
}

const list = () => screen.findByRole('list', { name: /인기 곡$/ })
const rowTitles = async () => within(await list()).getAllByRole('listitem').map((row) => row.querySelector('a').textContent)

describe('ArtistSongsPage', () => {
    beforeEach(() => {
        Object.values(api).forEach((mock) => mock.mockReset())
    })

    it('인기순 그대로 커버·앨범·평점·길이를 한 줄씩 보임', async () => {
        setMediaMatches('(min-width: 768px)', true)
        mockSongs(SONGS)
        renderPage()

        expect(await rowTitles()).toEqual(['곡 1', '평가된 곡', '곡 3'])
        expect(screen.getByRole('heading', { level: 1, name: 'Gasu의 인기 곡' })).toBeInTheDocument()
        const row = within(screen.getAllByRole('listitem')[1])
        expect(row.getByRole('link', { name: '평가된 곡' })).toHaveAttribute('href', '/songs/102')
        expect(row.getByRole('link', { name: '둘째 앨범' })).toHaveAttribute('href', '/albums/2')
        expect(row.getByText('4.5')).toBeInTheDocument()
        expect(row.getByText('4:12')).toBeInTheDocument()
        expect(within(screen.getAllByRole('listitem')[0]).queryByText('평균 평점')).toBeNull()
    })

    it('768px 미만에서는 줄 링크에 덮이는 앨범을 글자로 두어 Tab이 재생·곡·더 보기만 거침', async () => {
        mockSongs([RATED])
        const { events } = renderPage()

        const row = within(within(await list()).getByRole('listitem'))
        expect(row.getByText(/둘째 앨범/)).toHaveTextContent('둘째 앨범 · 2002')
        row.getByRole('button', { name: '평가된 곡 미리듣기' }).focus()
        await events.tab()
        expect(row.getByRole('link', { name: '평가된 곡' })).toHaveFocus()
        await events.tab()
        expect(row.getByRole('button', { name: '평가된 곡 더 보기' })).toHaveFocus()
    })

    it('뒤로 줄 없이 제목의 이름이 아티스트 화면 링크', async () => {
        mockSongs(SONGS)
        renderPage()

        await list()
        const heading = screen.getByRole('heading', { level: 1, name: 'Gasu의 인기 곡' })
        expect(within(heading).getByRole('link', { name: 'Gasu' })).toHaveAttribute('href', '/artists/Gasu?id=123')
        expect(screen.getAllByRole('link', { name: 'Gasu' })).toHaveLength(1)
    })

    it('아티스트 화면에서 오면 그 화면의 이름을 쓰고 조건을 바꿔도 유지', async () => {
        mockSongs(SONGS)
        const { events, getLocation } = renderPage('', { location: { state: { artistName: '가수' } } })

        await list()
        expect(screen.getByRole('heading', { level: 1, name: '가수의 인기 곡' })).toBeInTheDocument()
        expect(screen.getByRole('link', { name: '가수' })).toHaveAttribute('href', `/artists/${encodeURIComponent('가수')}?id=123`)

        await events.click(screen.getByRole('radio', { name: '평점 높은 순' }))
        expect(getLocation().state).toEqual({ artistName: '가수' })
        expect(screen.getByRole('heading', { level: 1, name: '가수의 인기 곡' })).toBeInTheDocument()
    })

    it('평점 높은 순으로 바꾸면 목록과 주소가 함께 바뀌고 인기순은 주소에서 빠짐', async () => {
        mockSongs(SONGS)
        const { events, getLocation } = renderPage()
        await list()
        expect(screen.getAllByRole('radio').map((radio) => radio.textContent)).toEqual(['인기순', '평점 높은 순'])

        await events.click(screen.getByRole('radio', { name: '평점 높은 순' }))
        expect(await rowTitles()).toEqual(['평가된 곡', '곡 1', '곡 3'])
        expect(getLocation().search).toBe('?sort=rating')

        await events.click(screen.getByRole('radio', { name: '인기순' }))
        expect(await rowTitles()).toEqual(['곡 1', '평가된 곡', '곡 3'])
        expect(getLocation().search).toBe('')
    })

    it('주소의 정렬로 바로 열리고 모르는 값은 인기순', async () => {
        mockSongs(SONGS)
        const first = renderPage('?sort=rating')
        expect(await rowTitles()).toEqual(['평가된 곡', '곡 1', '곡 3'])
        first.unmount()

        renderPage('?sort=latest')
        expect(await rowTitles()).toEqual(['곡 1', '평가된 곡', '곡 3'])
        expect(screen.getByRole('radio', { name: '인기순' })).toBeChecked()
    })

    it('평가된 곡이 없으면 정렬을 두지 않음', async () => {
        mockSongs([song(1), song(3)])
        renderPage('?sort=rating')

        expect(await rowTitles()).toEqual(['곡 1', '곡 3'])
        expect(screen.queryByRole('radiogroup')).toBeNull()
    })

    it('정렬 말고 다른 조건은 두지 않음', async () => {
        mockSongs(Array.from({ length: 20 }, (_, index) => song(index, { album: `앨범 ${index}`, itunesCollectionId: index + 1, reviewCount: 1 })))
        renderPage()

        await list()
        expect(screen.queryByRole('combobox')).toBeNull()
        expect(screen.queryByRole('searchbox')).toBeNull()
        expect(screen.queryByRole('button', { name: /평가 있는 곡만/ })).toBeNull()
    })

    it('커버 위 재생 단추는 지금 보이는 순서대로 이어 들음', async () => {
        mockSongs(SONGS)
        const play = vi.fn()
        const player = { play, toggle: vi.fn(), isCurrent: () => false, playing: false }
        const { events } = renderPage('?sort=rating', { ui: <PlayerContext value={player}><ArtistSongsPage /></PlayerContext> })

        await events.click(await screen.findByRole('button', { name: '곡 1 미리듣기' }))

        const [queue, index] = play.mock.calls[0]
        expect(queue.map((item) => item.id)).toEqual(['102', '101', '103'])
        expect(index).toBe(1)
    })

    it.each([
        ['평가하기', '로그인하면 이 곡을 평가할 수 있습니다.'],
        ['리스트에 담기', '로그인하면 이 곡을 리스트에 담을 수 있습니다.'],
        ['나중에 듣기', '로그인하면 이 곡을 나중에 듣기에 담을 수 있습니다.'],
    ])('비로그인으로 메뉴의 %s를 누르면 이유와 돌아올 위치를 들고 로그인 화면으로 감', async (name, message) => {
        mockSongs(SONGS)
        const { events, getLocation } = renderPage('?sort=rating')

        await events.click(await screen.findByRole('button', { name: '평가된 곡 더 보기' }))
        await events.click(within(await screen.findByRole('dialog')).getByRole('button', { name }))

        expect(getLocation().pathname).toBe('/login')
        expect(getLocation().state.prompt).toMatchObject({ title: '평가된 곡', message })
        expect(getLocation().state.resume).toBeUndefined()
        expect(getLocation().state.from).toMatchObject({ pathname: '/artists/123/songs', search: '?sort=rating' })
    })

    it('넓은 화면의 메뉴는 누른 줄에 붙고, 다른 줄의 단추를 누르면 그 줄로 옮겨 감', async () => {
        setMediaMatches('(min-width: 768px)', true)
        mockSongs(SONGS)
        const { events } = renderPage('', { user: { username: 'me' } })
        const button = (title) => screen.getByRole('button', { name: `${title} 더 보기` })

        await list()
        await events.click(button('곡 1'))
        expect(button('곡 1')).toHaveAttribute('aria-controls', screen.getByRole('dialog', { name: '곡 1' }).id)

        await events.click(button('곡 3'))
        expect(screen.getAllByRole('dialog')).toHaveLength(1)
        expect(button('곡 3')).toHaveAttribute('aria-controls', screen.getByRole('dialog', { name: '곡 3' }).id)
        expect(button('곡 1')).toHaveAttribute('aria-expanded', 'false')
    })

    it('메뉴에서 나중에 듣기에 담음', async () => {
        mockSongs(SONGS)
        api.put.mockResolvedValue({})
        const { events } = renderPage('', { user: { username: 'me' } })

        await events.click(await screen.findByRole('button', { name: '곡 1 더 보기' }))
        await events.click(within(await screen.findByRole('dialog')).getByRole('button', { name: '나중에 듣기' }))

        expect(api.put).toHaveBeenCalledWith('/api/users/me/listen-later/song/101')
        expect(await screen.findByText('나중에 듣기에 담았습니다.')).toBeInTheDocument()
    })

    it('메뉴에서 리스트에 담기 대화상자를 엶', async () => {
        mockSongs(SONGS, {}, { '/api/users/me/lists': () => Promise.resolve({ data: [] }) })
        const { events } = renderPage('', { user: { username: 'me' } })

        await events.click(await screen.findByRole('button', { name: '곡 1 더 보기' }))
        await events.click(within(await screen.findByRole('dialog')).getByRole('button', { name: '리스트에 담기' }))

        expect(await screen.findByRole('dialog', { name: '리스트에 담기' })).toBeInTheDocument()
        expect(api.get).toHaveBeenCalledWith('/api/users/me/lists', { params: { type: 'SONG', itunesId: 101 } })
    })

    it('메뉴에서 평가하면 이미 남긴 평가는 수정으로 열림', async () => {
        mockSongs(SONGS, {}, { '/api/songs/12/status': () => Promise.resolve({ data: { myReview: { id: 7, rating: 4 }, listenCount: 0 } }) })
        const { events } = renderPage('', { user: { username: 'me' } })

        await events.click(await screen.findByRole('button', { name: '평가된 곡 더 보기' }))
        await events.click(within(await screen.findByRole('dialog')).getByRole('button', { name: '평가하기' }))

        expect(await screen.findByRole('dialog', { name: '평가 수정' })).toBeInTheDocument()
    })

    it('일부만 불러왔으면 알리고 다시 시도할 수 있음', async () => {
        mockSongs(SONGS, { partial: true })
        const { events } = renderPage()

        await list()
        expect(screen.getByRole('alert')).toHaveTextContent('일부 곡만 불러왔습니다')
        mockSongs(SONGS)
        await events.click(screen.getByRole('button', { name: '다시 시도' }))
        await waitFor(() => expect(screen.queryByRole('alert')).toBeNull())
    })

    it('불러오지 못하면 다시 시도, 없는 아티스트는 404 화면', async () => {
        api.get.mockRejectedValueOnce(new Error('Network Error'))
        const first = renderPage()
        expect(await screen.findByText('인기 곡을 불러오지 못했습니다. 잠시 후 다시 시도해 주세요.')).toBeInTheDocument()
        mockSongs(SONGS)
        await first.events.click(screen.getByRole('button', { name: '다시 시도' }))
        expect(await rowTitles()).toHaveLength(3)
        first.unmount()

        api.get.mockRejectedValueOnce(Object.assign(new Error('Not Found'), { response: { status: 404 } }))
        renderPage()
        expect(await screen.findByRole('heading', { name: /찾을 수 없/ })).toBeInTheDocument()
    })
})
