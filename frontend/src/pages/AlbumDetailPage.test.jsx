import { act, screen, waitFor, within } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import api from '../api/axios'
import ScrollManager from '../components/layout/ScrollManager'
import { clearListSnapshots } from '../hooks/useListSnapshot'
import { BELOW_LG, BELOW_MD } from '../hooks/useMediaQuery'
import { setMediaMatches } from '../test/browserMocks'
import { mockPageScroll } from '../test/pageScroll'
import { renderWithProviders } from '../test/render'
import { clearScrollPositions } from '../utils/scrollPositions'
import AlbumDetailPage from './AlbumDetailPage'

vi.mock('../api/axios', () => ({ default: { get: vi.fn(), post: vi.fn(), put: vi.fn(), delete: vi.fn() } }))

const ALBUM = {
    collectionId: 2001,
    itunesArtistId: 55,
    title: 'Parachutes',
    artist: 'Coldplay',
    artworkUrl: 'https://example.test/parachutes.jpg',
    releaseDate: '2000-07-10T00:00:00Z',
    genre: 'Alternative',
    trackCount: 2,
    tracks: [
        { itunesTrackId: 1001, trackNumber: 1, title: 'Don\'t Panic', durationMs: 137000 },
        { itunesTrackId: 1002, trackNumber: 2, title: 'Shiver', durationMs: 299000 },
    ],
}

const NO_RATERS = { lead: null, totalCount: 0, withdrawnCount: 0, content: [], page: 0, size: 10, last: true }
const rater = (id, username) => ({ id, username, avatarPath: null, operator: false, rating: 4, ratedAt: '2026-12-01T10:00:00' })

function mockAlbumApi(overrides = {}) {
    api.get.mockImplementation((url) => {
        if (overrides[url]) return Promise.resolve(overrides[url])
        if (url === '/api/albums/2001') return Promise.resolve({ data: ALBUM })
        if (url === '/api/albums/2001/ratings') {
            return Promise.resolve({ data: { reviewCount: 2, writtenReviewCount: 2, averageRating: 4.5, distribution: [{ rating: 4.5, count: 2 }] } })
        }
        if (url === '/api/albums/2001/status') {
            return Promise.resolve({ data: { listenLater: false, listenCount: 0, myReview: null } })
        }
        if (url.startsWith('/api/albums/2001/reviews')) {
            return Promise.resolve({ data: { content: [], last: true } })
        }
        if (url === '/api/albums/2001/raters/followed') return Promise.resolve({ data: [] })
        if (url.startsWith('/api/albums/2001/raters/rating-only')) return Promise.resolve({ data: NO_RATERS })
        if (url.includes('/albums?artistId=55')) return Promise.resolve({ data: [] })
        if (url.startsWith('/api/lists/by-item') || url.includes('/lists?')) return Promise.resolve({ data: [] })
        return Promise.resolve({ data: {} })
    })
}

const renderAlbum = (options = {}) => renderWithProviders(<AlbumDetailPage />, {
    route: options.route ?? '/albums/2001',
    path: '/albums/:itunesCollectionId',
    ...options,
})

describe('AlbumDetailPage', () => {
    beforeEach(() => {
        api.get.mockReset()
        api.post.mockReset()
        api.put.mockReset()
        api.delete.mockReset()
    })

    it('첫 화면에서는 전체 리뷰 목록을 불러오지 않고, 분포를 눌러 리뷰 화면을 열 때 조회', async () => {
        mockAlbumApi()
        const { events } = renderAlbum()

        expect(await screen.findByRole('heading', { name: 'Parachutes' })).toBeInTheDocument()
        await waitFor(() => expect(api.get).toHaveBeenCalledWith(expect.stringContaining('/api/albums/2001/reviews?hasText=true&sort=likeCount'), expect.anything()))
        expect(api.get.mock.calls.some(([url]) => url.includes('sort=createdAt'))).toBe(false)

        await events.click(await screen.findByRole('button', { name: '4.5점 2명' }))
        await waitFor(() => expect(api.get).toHaveBeenCalledWith(expect.stringContaining('/api/albums/2001/reviews?hasText=true&sort=createdAt'), expect.anything()))
    })

    it.each([
        ['글 리뷰가 0개', { writtenReviewCount: 0 }],
        ['글 리뷰 수를 모름', {}],
    ])('%s: 막대를 누르면 리뷰 화면에 별점만 남긴 사람이 바로 보임', async (_, counts) => {
        mockAlbumApi({
            '/api/albums/2001/ratings': { data: { reviewCount: 2, ...counts, averageRating: 4.5, distribution: [{ rating: 4.5, count: 2 }] } },
            '/api/albums/2001/raters/rating-only?rating=4.5&size=10': { data: { ...NO_RATERS, lead: rater(7, '밤편지'), totalCount: 2, content: [rater(7, '밤편지'), rater(8, 'listener')] } },
        })
        const { events, getLocation } = renderAlbum()

        await events.click(await screen.findByRole('button', { name: '4.5점 2명' }))
        expect(getLocation().search).toBe('?tab=reviews&rating=4.5')
        expect(await screen.findByRole('heading', { level: 3, name: '별점만 남긴 사람 2' })).toBeInTheDocument()
        expect(screen.getByRole('link', { name: 'listener' })).toHaveAttribute('href', '/users/8')
        expect(screen.queryByText('4.5점 리뷰가 없습니다')).toBeNull()
    })

    it('팔로우한 사람이 평가했으면 평균 아래에 이름을 보임', async () => {
        mockAlbumApi({ '/api/albums/2001/raters/followed': { data: [rater(7, '밤편지')] } })
        renderAlbum({ user: { username: 'me' } })
        expect((await screen.findByRole('link', { name: '밤편지' })).closest('div')).toHaveTextContent('밤편지님 외 1명이 평가했습니다')
    })

    it('본문 시작이 지나가 있으면 리뷰 화면을 열고 닫을 때 본문 시작으로 맞춤', async () => {
        clearScrollPositions()
        const scroll = mockPageScroll({ bodyTop: 500 })
        try {
            mockAlbumApi()
            const { events } = renderWithProviders(<><ScrollManager /><AlbumDetailPage /></>, { route: '/albums/2001', path: '/albums/:itunesCollectionId' })
            const bar = await screen.findByRole('button', { name: '4.5점 2명' })
            act(() => window.scrollTo(0, 900))
            scroll.calls.length = 0

            await events.click(bar)
            await waitFor(() => expect(scroll.calls).toEqual([{ top: 484, behavior: 'smooth' }]))
            await events.click(await screen.findByRole('button', { name: '앨범 정보 보기' }))
            await screen.findByRole('heading', { level: 2, name: '평가 및 리뷰' })
            expect(window.scrollY).toBe(484)
        } finally {
            scroll.restore()
        }
    })

    it('머리 별점은 반올림한 별 대신 보이는 평균과 같은 값 하나만 읽음', async () => {
        mockAlbumApi({ '/api/albums/2001/ratings': { data: { reviewCount: 7, writtenReviewCount: 5, averageRating: 4.3, distribution: [] } } })
        renderAlbum()
        const head = within((await screen.findByRole('heading', { level: 1, name: 'Parachutes' })).closest('.mb-cover-head'))

        expect(await head.findByText('5점 만점에 4.3점')).toBeInTheDocument()
        expect(head.queryByRole('img', { name: /5점 만점에/ })).toBeNull()
    })

    it('리뷰 화면을 열면 제목에, 닫으면 눌렀던 막대에 초점', async () => {
        mockAlbumApi()
        const { events } = renderAlbum()

        await events.click(await screen.findByRole('button', { name: '4.5점 2명' }))
        expect(await screen.findByRole('heading', { level: 2, name: 'Parachutes 4.5점 리뷰 0' })).toHaveFocus()
        await events.click(screen.getByRole('button', { name: '앨범 정보 보기' }))
        await waitFor(() => expect(screen.getByRole('button', { name: '4.5점 2명' })).toHaveFocus())
    })

    it("글 있는 리뷰가 있을 때만 '인기 리뷰'와 '모두 보기'를 카드 위에 둠", async () => {
        const written = { id: 9, rating: 4.5, headline: '새벽에 듣는 앨범', comment: '', username: 'lofi_cat', likeCount: 2, liked: false, createdAt: '2026-12-01T10:00:00' }
        mockAlbumApi()
        const { unmount } = renderAlbum()
        expect(await screen.findByText('아직 글로 남긴 리뷰가 없습니다.')).toBeInTheDocument()
        expect(screen.queryByRole('heading', { name: '인기 리뷰' })).toBeNull()
        unmount()
        clearListSnapshots()

        const fallback = api.get.getMockImplementation()
        api.get.mockImplementation((url, config) => (url.startsWith('/api/albums/2001/reviews?hasText=true')
            ? Promise.resolve({ data: { content: [written], last: true } })
            : fallback(url, config)))
        const { events } = renderAlbum()
        const card = await screen.findByText('새벽에 듣는 앨범')
        const more = screen.getByRole('button', { name: '인기 리뷰 모두 보기' })
        expect(more.compareDocumentPosition(card) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
        await events.click(more)
        expect(screen.queryByRole('tab')).toBeNull()
        await events.click(await screen.findByRole('button', { name: '앨범 정보 보기' }))
        expect(await screen.findByRole('heading', { name: '인기 리뷰' })).toBeInTheDocument()
    })

    it('로그인 사용자는 히어로 별 1탭으로 즉시 평점을 기록하고 되돌리기로 취소', async () => {
        mockAlbumApi()
        api.post.mockResolvedValueOnce({ data: { id: 77, rating: 4.5, headline: '', comment: '' } })
        api.delete.mockResolvedValueOnce({})
        const { events } = renderAlbum({ user: { id: 1, username: 'me' } })

        const ratingGroup = await screen.findByRole('radiogroup', { name: '바로 별점 남기기' })
        await events.click(within(ratingGroup).getByRole('radio', { name: '4.5점' }))

        await waitFor(() => expect(api.post).toHaveBeenCalledWith('/api/albums/2001/reviews', {
            rating: 4.5,
            headline: '',
            comment: '',
        }))
        expect(await screen.findAllByText('4.5점으로 평가했습니다.')).not.toHaveLength(0)

        await events.click(screen.getByRole('button', { name: '되돌리기' }))
        await waitFor(() => expect(api.delete).toHaveBeenCalledWith('/api/reviews/77'))
        expect(await screen.findByText('별점 기록을 되돌렸습니다.')).toBeInTheDocument()
    })

    it('이미 남긴 평점이 있으면 1탭 수정 후 되돌리기로 이전 별점 복구', async () => {
        mockAlbumApi({
            '/api/albums/2001/status': {
                data: {
                    listenLater: false,
                    listenCount: 0,
                    myReview: { id: 55, rating: 3.5, headline: '초기', comment: '초기 메모' },
                },
            },
        })
        api.put.mockResolvedValue({ data: { id: 55, rating: 5, headline: '초기', comment: '초기 메모' } })
        const { events } = renderAlbum({ user: { id: 1, username: 'me' } })

        const ratingGroup = await screen.findByRole('radiogroup', { name: '바로 별점 남기기' })
        await waitFor(() => expect(within(ratingGroup).getByRole('radio', { name: '3.5점' })).toBeChecked())

        await events.click(within(ratingGroup).getByRole('radio', { name: '5점' }))
        await waitFor(() => expect(api.put).toHaveBeenCalledWith('/api/reviews/55', {
            rating: 5,
            headline: '초기',
            comment: '초기 메모',
        }))
        expect(await screen.findByText('5점으로 수정했습니다.')).toBeInTheDocument()

        await events.click(screen.getByRole('button', { name: '되돌리기' }))
        await waitFor(() => expect(api.put).toHaveBeenCalledWith('/api/reviews/55', {
            rating: 3.5,
            headline: '초기',
            comment: '초기 메모',
        }))
        expect(await screen.findByText('이전 별점으로 되돌렸습니다.')).toBeInTheDocument()
    })

    it('나중에 듣기에 담은 앨범을 별로 평가하면 빠졌다고 알리고, 되돌리면 다시 담은 뒤 평가를 지움', async () => {
        mockAlbumApi()
        api.post.mockResolvedValueOnce({ data: { id: 77, rating: 4, headline: '', comment: '', removedFromListenLater: true } })
        api.put.mockResolvedValueOnce({})
        api.delete.mockResolvedValueOnce({})
        const { events } = renderAlbum({ user: { id: 1, username: 'me' } })

        const ratingGroup = await screen.findByRole('radiogroup', { name: '바로 별점 남기기' })
        await events.click(within(ratingGroup).getByRole('radio', { name: '4점' }))
        expect(await screen.findAllByText('4점으로 평가했습니다. 나중에 듣기에서도 뺐습니다.')).not.toHaveLength(0)

        await events.click(screen.getByRole('button', { name: '되돌리기' }))
        await waitFor(() => expect(api.delete).toHaveBeenCalledWith('/api/reviews/77'))
        expect(api.put).toHaveBeenCalledWith('/api/users/me/listen-later/album/2001')
        expect(api.put.mock.invocationCallOrder[0]).toBeLessThan(api.delete.mock.invocationCallOrder[0])
    })

    it('되돌리기가 실패하면 오류 토스트로 알리고 내 별점·집계를 서버 값으로 다시 받음', async () => {
        const server = { rating: 3.5 }
        mockAlbumApi()
        const fallback = api.get.getMockImplementation()
        api.get.mockImplementation((url, config) => {
            if (url === '/api/albums/2001/status') {
                return Promise.resolve({ data: { listenLater: false, listenCount: 0, myReview: { id: 55, rating: server.rating, headline: '', comment: '' } } })
            }
            return fallback(url, config)
        })
        api.put
            .mockImplementationOnce(() => {
                server.rating = 5
                return Promise.resolve({ data: { id: 55, rating: 5, headline: '', comment: '' } })
            })
            .mockRejectedValueOnce(Object.assign(new Error('Network Error'), { code: 'ERR_NETWORK' }))
        const { events } = renderAlbum({ user: { id: 1, username: 'me' } })
        const calls = (url) => api.get.mock.calls.filter(([called]) => called === url).length

        const ratingGroup = await screen.findByRole('radiogroup', { name: '바로 별점 남기기' })
        await waitFor(() => expect(within(ratingGroup).getByRole('radio', { name: '3.5점' })).toBeChecked())
        await events.click(within(ratingGroup).getByRole('radio', { name: '5점' }))
        expect(await screen.findByText('5점으로 수정했습니다.')).toBeInTheDocument()
        await waitFor(() => expect(within(ratingGroup).getByRole('radio', { name: '5점' })).toBeChecked())
        const statusBefore = calls('/api/albums/2001/status')
        const ratingsBefore = calls('/api/albums/2001/ratings')

        await events.click(screen.getByRole('button', { name: '되돌리기' }))

        expect(await screen.findByRole('alert')).toHaveTextContent('별점을 되돌리지 못했습니다. 잠시 후 다시 시도해 주세요.')
        expect(screen.queryByText('이전 별점으로 되돌렸습니다.')).not.toBeInTheDocument()
        await waitFor(() => expect(calls('/api/albums/2001/status')).toBeGreaterThan(statusBefore))
        expect(calls('/api/albums/2001/ratings')).toBeGreaterThan(ratingsBefore)
        // 되돌린 줄 알게 두지 않고 서버에 남은 별점 그대로
        expect(within(ratingGroup).getByRole('radio', { name: '5점' })).toBeChecked()
    })

    it('키보드로 저장한 뒤 내 평가를 다시 받는 동안에도 초점과 고른 별을 유지하고 두 번 만들지 않음', async () => {
        mockAlbumApi()
        const fallback = api.get.getMockImplementation()
        let release
        let created = false
        api.get.mockImplementation((url, config) => {
            if (url !== '/api/albums/2001/status' || !created) return fallback(url, config)
            return new Promise((resolve) => {
                release = () => resolve({ data: { listenLater: false, listenCount: 0, myReview: { id: 77, rating: 4.5, headline: '', comment: '' } } })
            })
        })
        api.post.mockImplementation(() => {
            created = true
            return Promise.resolve({ data: { id: 77, rating: 4.5, headline: '', comment: '' } })
        })
        const { events } = renderAlbum({ user: { id: 1, username: 'me' } })

        const ratingGroup = await screen.findByRole('radiogroup', { name: '바로 별점 남기기' })
        const first = within(ratingGroup).getByRole('radio', { name: '0.5점' })
        await waitFor(() => expect(first).toBeEnabled())
        first.focus()
        await events.keyboard('{ArrowLeft}{ArrowLeft}{Enter}')
        await waitFor(() => expect(release).toBeTypeOf('function'))

        const chosen = within(ratingGroup).getByRole('radio', { name: '4.5점' })
        expect(chosen).toBeChecked()
        expect(chosen).toHaveFocus()
        await events.keyboard('{ArrowLeft}{Enter}')
        expect(api.post).toHaveBeenCalledTimes(1)

        release()
        await waitFor(() => expect(ratingGroup).not.toHaveAttribute('aria-busy'))
        expect(chosen).toBeChecked()
        expect(chosen).toHaveFocus()
    })

    it('비로그인 사용자가 히어로 별을 누르면 로그인 화면으로 이동', async () => {
        mockAlbumApi()
        const { events, getLocation } = renderAlbum()

        const ratingGroup = await screen.findByRole('radiogroup', { name: '바로 별점 남기기' })
        await events.click(within(ratingGroup).getByRole('radio', { name: '4점' }))

        expect(getLocation().pathname).toBe('/login')
        expect(api.post).not.toHaveBeenCalled()
    })

    it.each([
        ['리스트에 담기', '로그인하면 이 앨범을 리스트에 담을 수 있습니다.'],
        ['나중에 듣기', '로그인하면 이 앨범을 나중에 듣기에 담을 수 있습니다.'],
        ['들은 날 기록', '로그인하면 들은 날을 기록할 수 있습니다.'],
    ])('비로그인이 %s를 누르면 이유를 들고 로그인 화면으로 감', async (name, message) => {
        mockAlbumApi()
        const { events, getLocation } = renderAlbum()
        await screen.findByRole('heading', { level: 1, name: 'Parachutes' })

        if (name === '들은 날 기록') await events.click(screen.getByRole('button', { name: '동작 더 보기' }))
        await events.click(screen.getByRole('button', { name }))

        expect(getLocation().pathname).toBe('/login')
        expect(getLocation().state.prompt).toMatchObject({ title: 'Parachutes', message })
        expect(getLocation().state.resume).toBeUndefined()
    })

    it('로그인하고 돌아오면 고른 별점을 평가 창에 채워 엶', async () => {
        mockAlbumApi()
        renderAlbum({ route: { pathname: '/albums/2001', state: { resumeRating: 4.5 } }, user: { id: 1, username: 'me' } })

        const dialog = within(await screen.findByRole('dialog'))
        expect(dialog.getByRole('radio', { name: '4.5점' })).toBeChecked()
        expect(api.post).not.toHaveBeenCalled()
    })

    it('동작은 곡 상세처럼 머리의 둥근 단추로, 들은 날·링크 복사는 동작 더 보기 시트로 엶', async () => {
        mockAlbumApi()
        const { events } = renderAlbum()

        await screen.findByRole('heading', { level: 1, name: 'Parachutes' })
        expect(screen.getByRole('button', { name: '리스트에 담기' })).toBeInTheDocument()
        expect(screen.getByRole('button', { name: '나중에 듣기' })).toBeInTheDocument()
        expect(screen.getByRole('link', { name: '이 앨범에서 디깅' })).toHaveAttribute('href', '/dig?seed=artist:55')
        expect(screen.queryByRole('button', { name: '링크 복사' })).toBeNull()
        expect(['리스트에 담기', '나중에 듣기', '동작 더 보기'].map((name) => screen.getByRole('button', { name }).textContent)).toEqual(['리스트', '나중에', '더 보기'])

        await events.click(screen.getByRole('button', { name: '동작 더 보기' }))
        const sheet = await screen.findByRole('dialog')
        expect(within(sheet).getByRole('button', { name: '링크 복사' })).toBeInTheDocument()
        expect(within(sheet).getByRole('button', { name: /들은 날 기록/ })).toBeInTheDocument()
    })

    it.each([['휴대폰 시트', false], ['넓은 화면 메뉴', true]])('%s에서 링크를 복사하면 닫히고 토스트로 알림', async (_, wide) => {
        setMediaMatches('(min-width: 768px)', wide)
        mockAlbumApi()
        const { events } = renderAlbum()

        await events.click(await screen.findByRole('button', { name: '동작 더 보기' }))
        const menu = within(screen.getByRole('dialog', { name: 'Parachutes' }))
        await events.click(menu.getByRole('button', { name: '링크 복사' }))

        expect(await screen.findByText('링크를 복사했습니다.')).toBeInTheDocument()
        expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
        expect(await navigator.clipboard.readText()).toBe(window.location.href)
    })
})

describe('AlbumDetailPage 수록곡', () => {
    beforeEach(() => {
        api.get.mockReset()
    })

    it('한 곡짜리 앨범은 수록곡 목록을 두지 않고 정보가 전체 폭을 쓰며, 미리듣기 출처는 정보 아래에 남음', async () => {
        mockAlbumApi({
            '/api/albums/2001': { data: { ...ALBUM, trackCount: 1, tracks: [{ ...ALBUM.tracks[0], previewUrl: 'https://example.test/p.m4a' }] } },
        })
        renderAlbum()

        const info = await screen.findByRole('region', { name: '정보' })
        expect(screen.queryByRole('heading', { name: '수록곡' })).toBeNull()
        expect(info.parentElement.className).not.toContain('lg:grid-cols')
        expect(within(info).getByText('미리듣기 제공: iTunes')).toBeInTheDocument()
    })

    it('한 곡짜리 앨범은 정보의 수록곡 줄에서 그 곡으로 감', async () => {
        mockAlbumApi({ '/api/albums/2001': { data: { ...ALBUM, trackCount: 1, tracks: [ALBUM.tracks[0]] } } })
        const { events, getLocation } = renderAlbum()

        const info = within(await screen.findByRole('region', { name: '정보' }))
        expect(info.getByText('수록곡').nextElementSibling).toHaveTextContent(/^Don't Panic$/)
        await events.click(info.getByRole('link', { name: "Don't Panic" }))
        expect(getLocation().pathname).toBe('/songs/1001')
    })

    it('두 곡부터는 수록곡 목록을 보이고 정보에는 곡 수만 둠', async () => {
        mockAlbumApi()
        renderAlbum()
        expect(await screen.findByRole('heading', { name: '수록곡' })).toBeInTheDocument()
        expect(within(screen.getByRole('region', { name: '정보' })).getByText('2곡')).toBeInTheDocument()
    })
})

describe('AlbumDetailPage 별점 필터', () => {
    beforeEach(() => {
        api.get.mockReset()
        clearListSnapshots()
    })

    // 리뷰 화면에는 같은 막대가 위쪽 카드(lg 미만)와 옆 칸(lg부터)에 있고 CSS로 한쪽만 보임
    const sideBar = async (name) => within(await screen.findByRole('complementary')).findByRole('button', { name })

    const albumReview = (id, headline, rating) => ({
        id,
        rating,
        headline,
        comment: `${headline} 본문`,
        username: `listener${id}`,
        likeCount: 0,
        liked: false,
        createdAt: '2026-12-01T10:00:00',
    })

    // 리뷰 화면 목록(정렬이 최신순인 요청)만 별점별로 응답. 인기 리뷰(likeCount)는 기본 응답
    const mockFilteredReviews = (handler) => {
        mockAlbumApi({
            '/api/albums/2001/ratings': {
                data: { reviewCount: 14, writtenReviewCount: 3, averageRating: 3.8, distribution: [{ rating: 4.5, count: 2 }, { rating: 3.5, count: 12 }] },
            },
            '/api/albums/2001/raters/rating-only?rating=4.5&size=10': { data: { ...NO_RATERS, lead: rater(7, '밤편지'), totalCount: 1, content: [rater(7, '밤편지')] } },
        })
        const fallback = api.get.getMockImplementation()
        api.get.mockImplementation((url, config) => {
            if (url.startsWith('/api/albums/2001/reviews?hasText=true&sort=createdAt') && config?.params) {
                const rating = new URLSearchParams(url.split('?')[1]).get('rating')
                return Promise.resolve({ data: handler(rating, config.params.page) })
            }
            return fallback(url, config)
        })
    }

    const listUrls = () => api.get.mock.calls
        .filter(([url, config]) => url.startsWith('/api/albums/2001/reviews?hasText=true&sort=createdAt') && config?.params)
        .map(([url, config]) => `${url} page=${config.params.page}`)

    it('분포를 누르면 rating을 붙여 서버에서 다시 받고, 더 보기도 그 별점 안에서 이어 받으며, 0건이면 그 별점 빈 상태', async () => {
        mockFilteredReviews((rating, pageNumber) => {
            if (rating === '4.5') {
                return pageNumber === 0
                    ? { content: [albumReview(71, '4.5점 첫 리뷰', 4.5)], last: false }
                    : { content: [albumReview(70, '4.5점 둘째 리뷰', 4.5)], last: true }
            }
            if (rating === '3.5') return { content: [], last: true }
            return { content: [albumReview(60, '전체 리뷰', 3.5)], last: true }
        })
        const { events } = renderAlbum({ route: '/albums/2001?tab=reviews' })

        await screen.findByRole('heading', { level: 1, name: 'Parachutes' })
        expect(await screen.findByText('전체 리뷰')).toBeInTheDocument()

        await events.click(await sideBar('4.5점 2명'))
        expect(await screen.findByText('4.5점 첫 리뷰')).toBeInTheDocument()
        expect(screen.queryByText('전체 리뷰')).not.toBeInTheDocument()
        expect(await screen.findByText(/별점만 남겼습니다/)).toHaveTextContent('님이 별점만 남겼습니다')
        await events.click(screen.getByRole('button', { name: '더 보기' }))
        expect(await screen.findByText('4.5점 둘째 리뷰')).toBeInTheDocument()

        await events.click(await sideBar('3.5점 12명'))
        expect(await screen.findByText('3.5점 리뷰가 없습니다')).toBeInTheDocument()
        expect(screen.queryByText(/불러온 리뷰/)).not.toBeInTheDocument()

        await events.click(screen.getByRole('button', { name: '전체 리뷰 보기' }))
        expect(await screen.findByText('전체 리뷰')).toBeInTheDocument()
        expect(listUrls()).toEqual([
            '/api/albums/2001/reviews?hasText=true&sort=createdAt page=0',
            '/api/albums/2001/reviews?hasText=true&sort=createdAt&rating=4.5 page=0',
            '/api/albums/2001/reviews?hasText=true&sort=createdAt&rating=4.5 page=1',
            '/api/albums/2001/reviews?hasText=true&sort=createdAt&rating=3.5 page=0',
            '/api/albums/2001/reviews?hasText=true&sort=createdAt page=0',
        ])
    })

    it('좁은 화면은 분포를 눌러 리뷰 화면을 열고, 내 별점은 분포 카드 안에 하나만. 닫으면 분포 단추로 초점 복귀', async () => {
        setMediaMatches(BELOW_MD, true)
        setMediaMatches(BELOW_LG, true)
        mockAlbumApi()
        const { events, getLocation } = renderAlbum()

        await events.click(await screen.findByRole('button', { name: '별점별 리뷰 보기' }))
        expect(getLocation().search).toBe('?tab=reviews')
        const card = screen.getAllByRole('heading', { level: 2, name: '별점 분포' }).map((title) => title.closest('.lg\\:hidden')).find(Boolean)
        const groups = screen.getAllByRole('radiogroup', { name: '바로 별점 남기기' })
        expect(groups).toHaveLength(1)
        expect(card).toContainElement(groups[0])

        await events.click(screen.getByRole('button', { name: '앨범 정보 보기' }))
        await waitFor(() => expect(screen.getByRole('button', { name: '별점별 리뷰 보기' })).toHaveFocus())
    })

    it('좁은 화면은 리뷰 화면 위쪽 낮은 분포로도 별점을 고름', async () => {
        mockFilteredReviews((rating) => ({ content: [albumReview(60, `${rating ?? '모든'} 별점 리뷰`, 3.5)], last: true }))
        const { events, getLocation } = renderAlbum({ route: '/albums/2001?tab=reviews' })

        expect(await screen.findByText('모든 별점 리뷰')).toBeInTheDocument()
        const topCard = screen.getAllByRole('heading', { level: 2, name: '별점 분포' }).map((title) => title.closest('.lg\\:hidden')).find(Boolean)
        await events.click(within(topCard).getByRole('button', { name: '4.5점 2명' }))
        expect(await screen.findByText('4.5 별점 리뷰')).toBeInTheDocument()
        expect(getLocation().search).toBe('?tab=reviews&rating=4.5')
    })

    const heading = (name) => screen.findByRole('heading', { level: 2, name })

    it('제목은 형태 표시를 뗀 앨범 이름과 글 리뷰 수이고, 리뷰 화면에서는 문서 제목도 앨범 이름과 리뷰', async () => {
        mockAlbumApi({ '/api/albums/2001': { data: { ...ALBUM, title: 'Parachutes - EP' } } })
        const { events } = renderAlbum({ route: '/albums/2001?tab=reviews' })

        expect(await heading('Parachutes 리뷰 2')).toBeInTheDocument()
        await waitFor(() => expect(document.title).toBe('Parachutes 리뷰 · Wavespace'))
        await events.click(screen.getByRole('button', { name: '앨범 정보 보기' }))
        await waitFor(() => expect(document.title).toBe('Parachutes - EP · Coldplay · Wavespace'))
    })

    it('필터 중 제목의 수는 분포의 인원이 아니라 끝까지 받은 글 리뷰 수이고, 다 받기 전에는 수를 뺌', async () => {
        mockFilteredReviews((rating, pageNumber) => (pageNumber === 0
            ? { content: [albumReview(71, '첫 리뷰', 3.5), albumReview(70, '둘째 리뷰', 3.5)], last: false }
            : { content: [albumReview(69, '셋째 리뷰', 3.5)], last: true }))
        const { events } = renderAlbum({ route: '/albums/2001?tab=reviews&rating=3.5' })

        expect(await screen.findByText('첫 리뷰')).toBeInTheDocument()
        expect(await heading('Parachutes 3.5점 리뷰')).toBeInTheDocument()
        await events.click(screen.getByRole('button', { name: '더 보기' }))
        expect(within(await heading('Parachutes 3.5점 리뷰 3')).getByText('Parachutes 3.5점')).toHaveClass('sr-only')
    })

    it('고른 별점은 주소에 남아 그대로 열리고, 바꾸거나 풀어도 닫으면 첫 화면으로 한 번에 돌아감', async () => {
        mockFilteredReviews((rating) => ({ content: [albumReview(60, `${rating ?? '모든'} 별점 리뷰`, 3.5)], last: true }))
        const direct = renderAlbum({ route: '/albums/2001?tab=reviews&rating=4.5' })
        expect(await screen.findByText('4.5 별점 리뷰')).toBeInTheDocument()
        await direct.events.click(screen.getByRole('button', { name: '4.5점 필터 해제' }))
        expect(await screen.findByText('모든 별점 리뷰')).toBeInTheDocument()
        await direct.events.click(screen.getByRole('button', { name: '음악' }))
        expect(direct.getLocation().pathname).toBe('/songs')
        direct.unmount()

        const fallback = api.get.getMockImplementation()
        api.get.mockImplementation((url, config) => (url === '/api/albums/2001/ratings'
            ? Promise.resolve({ data: { reviewCount: 14, writtenReviewCount: 3, averageRating: 3.8, distribution: [{ rating: 4.5, count: 2 }, { rating: 3.5, count: 12 }] } })
            : fallback(url, config)))
        const { events, getLocation } = renderAlbum()
        await events.click(await screen.findByRole('button', { name: '4.5점 2명' }))
        expect(getLocation().search).toBe('?tab=reviews&rating=4.5')
        await events.click(await sideBar('3.5점 12명'))
        expect(getLocation().search).toBe('?tab=reviews&rating=3.5')
        await events.click(screen.getByRole('button', { name: '앨범 정보 보기' }))
        expect(await screen.findByRole('heading', { level: 2, name: '평가 및 리뷰' })).toBeInTheDocument()
        expect(getLocation().search).toBe('')
    })
})

describe('AlbumDetailPage 오류·없음 상태', () => {
    beforeEach(() => {
        api.get.mockReset()
    })

    const failAlbum = (error) => {
        mockAlbumApi()
        const fallback = api.get.getMockImplementation()
        const state = { fail: true }
        api.get.mockImplementation((url, config) => {
            if (state.fail && url === '/api/albums/2001') return Promise.reject(error)
            return fallback(url, config)
        })
        return state
    }

    it('네트워크 실패에는 다시 시도 블록만 보이고 주소 안내는 섞지 않음', async () => {
        const state = failAlbum(Object.assign(new Error('Network Error'), { code: 'ERR_NETWORK' }))
        const { events } = renderAlbum()

        const heading = await screen.findByRole('heading', { level: 1, name: '앨범 정보를 불러오지 못했습니다' })
        expect(heading.closest('[role="alert"]')).not.toBeNull()
        expect(screen.queryByText(/주소를 확인하거나/)).not.toBeInTheDocument()
        expect(screen.queryByRole('link', { name: '음악 찾기' })).not.toBeInTheDocument()

        state.fail = false
        await events.click(screen.getByRole('button', { name: '다시 시도' }))
        expect(await screen.findByRole('heading', { level: 1, name: 'Parachutes' })).toBeInTheDocument()
    })

    it('없는 앨범(404)은 주소 안내만 보이고 다시 시도·alert는 쓰지 않음', async () => {
        failAlbum(Object.assign(new Error('Not Found'), { response: { status: 404 } }))
        renderAlbum()

        const heading = await screen.findByRole('heading', { level: 1, name: '앨범을 찾을 수 없습니다' })
        expect(heading.closest('[role="alert"]')).toBeNull()
        expect(screen.getByText('주소를 확인하거나 앨범을 다시 검색해 주세요.')).toBeInTheDocument()
        expect(screen.queryByRole('button', { name: '다시 시도' })).not.toBeInTheDocument()
    })
})

describe('AlbumDetailPage 리뷰 화면', () => {
    const reviewOf = (id, values) => ({ id, rating: 4, headline: '', comment: `감상 ${id}`, username: `listener${id}`, likeCount: 0, liked: false, createdAt: '2026-12-01T10:00:00', ...values })
    const mine = reviewOf(55, { username: 'me', comment: '내가 남긴 감상' })
    const others = Array.from({ length: 14 }, (_, i) => reviewOf(100 + i))

    beforeEach(() => {
        api.get.mockReset()
        api.post.mockReset()
        api.put.mockReset()
        clearListSnapshots()
    })

    // 테스트가 server의 값을 바꾸면 다음 조회부터 반영. failPage는 실패시킬 페이지 번호
    const serveReviews = (server = {}) => {
        mockAlbumApi()
        const fallback = api.get.getMockImplementation()
        api.get.mockImplementation((url, config) => {
            if (url === '/api/albums/2001/status') return Promise.resolve({ data: { listenLater: false, listenCount: 0, myReview: server.myReview ?? null } })
            if (!url.startsWith('/api/albums/2001/reviews?hasText=true&sort=createdAt') || !config?.params) return fallback(url, config)
            const { page, size } = config.params
            if (server.failPage === page) return Promise.reject(Object.assign(new Error('Network Error'), { code: 'ERR_NETWORK' }))
            return Promise.resolve({ data: { content: others.slice(page * size, (page + 1) * size), last: (page + 1) * size >= others.length } })
        })
        return server
    }
    const openTab = () => renderAlbum({ route: '/albums/2001?tab=reviews', user: { id: 1, username: 'me' } })
    const likeIn = (card) => within(card).getByRole('button', { name: /^좋아요/ })

    it('주소로 바로 들어와 리뷰 화면을 닫은 뒤에도 뒤로는 앱 밖이 아니라 음악으로 감', async () => {
        serveReviews()
        const { events, getLocation } = renderAlbum({ route: '/albums/2001?tab=reviews' })

        await events.click(await screen.findByRole('button', { name: '앨범 정보 보기' }))
        expect(getLocation().search).toBe('')
        await events.click(screen.getByRole('button', { name: '음악' }))
        expect(getLocation().pathname).toBe('/songs')
    })

    it('나중에 듣기 실패는 리뷰 화면에서도 머리의 단추 줄 아래 한 곳에만 보이고, 가려졌으면 보이게 스크롤', async () => {
        serveReviews()
        api.put.mockRejectedValue(new Error('Network Error'))
        const scrollIntoView = vi.spyOn(Element.prototype, 'scrollIntoView')
        const { events } = openTab()

        const button = await screen.findByRole('button', { name: '나중에 듣기' })
        await waitFor(() => expect(button).toBeEnabled())
        await events.click(button)

        const alert = await screen.findByRole('alert')
        expect(alert).toHaveTextContent('나중에 듣기에 반영하지 못했습니다. 잠시 후 다시 시도해 주세요.')
        expect(button.closest('.mb-cover-head')).toContainElement(alert)
        expect(scrollIntoView).toHaveBeenCalledWith({ block: 'nearest', behavior: 'smooth' })

        await events.click(screen.getByRole('button', { name: '앨범 정보 보기' }))
        await screen.findByRole('heading', { level: 2, name: '정보' })
        expect(screen.getAllByRole('alert')).toHaveLength(1)
    })

    it('맨 앞에 고정된 내 리뷰의 좋아요도 반영하고, 응답을 기다리는 동안 더 눌러도 한 번만 보냄', async () => {
        const server = serveReviews({ myReview: mine })
        let finish
        api.post.mockReturnValue(new Promise((resolve) => { finish = resolve }))
        const { events } = openTab()
        const card = (await screen.findByText('내가 남긴 감상')).closest('article')

        await events.tripleClick(likeIn(card))
        expect(api.post).toHaveBeenCalledExactlyOnceWith('/api/reviews/55/like')

        server.myReview = { ...mine, liked: true, likeCount: 1 }
        await act(async () => finish({}))
        await waitFor(() => expect(likeIn(card)).toHaveAttribute('aria-pressed', 'true'))
    })

    it('관리자가 남의 리뷰를 숨기면 그 리뷰만 빠지고 별점 집계를 다시 받음', async () => {
        serveReviews()
        const served = api.get.getMockImplementation()
        let hiddenId = null
        api.get.mockImplementation(async (url, config) => {
            const response = await served(url, config)
            if (!hiddenId || !url.startsWith('/api/albums/2001/reviews')) return response
            return { data: { ...response.data, content: response.data.content.filter((review) => review.id !== hiddenId) } }
        })
        api.post.mockImplementation(async (_url, body) => { hiddenId = body.targetId })
        const { events } = renderAlbum({ route: '/albums/2001?tab=reviews', user: { id: 1, username: 'me', role: 'ADMIN' } })
        const card = (await screen.findByText('감상 100')).closest('article')
        const summaryCalls = () => api.get.mock.calls.filter(([url]) => url === '/api/albums/2001/ratings').length
        const before = summaryCalls()

        await events.click(within(card).getByRole('button', { name: '리뷰 메뉴' }))
        await events.click(screen.getByRole('menuitem', { name: '숨기기' }))
        await events.click(screen.getByRole('button', { name: '숨기기' }))

        expect(api.post).toHaveBeenCalledExactlyOnceWith('/api/admin/content/hide', { targetType: 'REVIEW', targetId: 100, note: null })
        await waitFor(() => expect(screen.queryByText('감상 100')).toBeNull())
        expect(screen.getByText('감상 101')).toBeInTheDocument()
        expect(summaryCalls()).toBeGreaterThan(before)
    })

    it('더 보기로 펼친 뒤 좋아요를 누르면 목록을 다시 받지 않고 그 리뷰만 바꿈', async () => {
        serveReviews()
        api.post.mockResolvedValue({})
        const { events } = openTab()
        await events.click(await screen.findByRole('button', { name: '더 보기' }))
        await waitFor(() => expect(screen.getAllByRole('article')).toHaveLength(14))

        const pages = () => api.get.mock.calls.filter(([url]) => url.includes('sort=createdAt')).map(([, config]) => config.params.page)
        await events.click(likeIn(screen.getAllByRole('article').at(-1)))
        expect(likeIn(screen.getAllByRole('article').at(-1))).toHaveAttribute('aria-pressed', 'true')
        expect(pages()).toEqual([0, 1])
        expect(screen.getAllByRole('article')).toHaveLength(14)
    })

    it('이어 받기에 실패하면 받은 리뷰 아래 더 보기 자리에서 알리고 그 자리에서 다시 시도', async () => {
        const server = serveReviews({ failPage: 1 })
        const { events } = openTab()
        await events.click(await screen.findByRole('button', { name: '더 보기' }))

        const notice = await screen.findByText('리뷰를 더 불러오지 못했습니다.')
        const last = screen.getAllByRole('article').at(-1)
        expect(last.compareDocumentPosition(notice) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
        expect(screen.queryByText(/리뷰를 불러오지 못했습니다/)).toBeNull()

        server.failPage = null
        await events.click(screen.getByRole('button', { name: '다시 시도' }))
        await waitFor(() => expect(screen.getAllByRole('article')).toHaveLength(14))
        expect(screen.queryByText('리뷰를 더 불러오지 못했습니다.')).toBeNull()
    })

    it('처음부터 받지 못하면 목록 자리에서 알림', async () => {
        serveReviews({ failPage: 0 })
        openTab()

        expect(await screen.findByText('리뷰를 불러오지 못했습니다. 잠시 후 다시 시도해 주세요.')).toBeInTheDocument()
        expect(screen.queryByText('리뷰를 더 불러오지 못했습니다.')).toBeNull()
    })
})
