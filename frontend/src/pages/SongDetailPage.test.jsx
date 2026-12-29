import { act, screen, waitFor, within } from '@testing-library/react'
import { Link, Route, Routes, useNavigate } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import api from '../api/axios'
import ScrollManager from '../components/layout/ScrollManager'
import { clearListSnapshots } from '../hooks/useListSnapshot'
import { BELOW_LG, BELOW_MD } from '../hooks/useMediaQuery'
import { setMediaMatches, setReducedMotion } from '../test/browserMocks'
import { mockPageScroll } from '../test/pageScroll'
import { renderWithProviders } from '../test/render'
import { clearScrollPositions } from '../utils/scrollPositions'
import SongDetailPage from './SongDetailPage'

vi.mock('../api/axios', () => ({ default: { get: vi.fn(), post: vi.fn(), put: vi.fn(), delete: vi.fn() } }))
vi.mock('react-youtube', () => ({ default: () => <div data-testid="youtube-embed" /> }))

const SONG = {
    id: 42,
    itunesTrackId: 1001,
    itunesCollectionId: 2001,
    title: 'Yellow',
    artist: 'Coldplay',
    album: 'Parachutes',
    imageUrl: 'https://example.test/cover.jpg',
    releaseYear: 2000,
    genre: 'Rock',
    durationMs: 269000,
    likeCount: 5,
    catalogStatus: 'ACTIVE',
}

const REVIEWS = [
    {
        id: 11,
        rating: 4.5,
        headline: '명곡',
        comment: '기타 리프가 좋습니다.',
        username: 'listener',
        likeCount: 3,
        likedByCurrentUser: false,
        createdAt: '2026-12-01T10:00:00',
    },
]

const NO_RATERS = { lead: null, totalCount: 0, withdrawnCount: 0, content: [], page: 0, size: 10, last: true }
const rater = (id, username) => ({ id, username, avatarPath: null, operator: false, rating: 4, ratedAt: '2026-12-01T10:00:00' })

function mockSongApi(overrides = {}) {
    api.get.mockImplementation((url) => {
        if (overrides[url]) return Promise.resolve(overrides[url])
        if (url === '/api/songs/itunes/1001') return Promise.resolve({ data: SONG })
        if (url === '/api/songs/42/ratings') {
            return Promise.resolve({ data: { reviewCount: 1, writtenReviewCount: 1, averageRating: 4.5, distribution: [{ rating: 4.5, count: 1 }] } })
        }
        if (url === '/api/songs/42/status') {
            return Promise.resolve({ data: { liked: false, listenLater: false, reviewed: false, myReview: null, listenCount: 0 } })
        }
        if (url.startsWith('/api/reviews?songId=42')) {
            return Promise.resolve({ data: { content: REVIEWS, page: 0, size: 20, last: true } })
        }
        if (url === '/api/songs/42/raters/followed') return Promise.resolve({ data: [] })
        if (url.startsWith('/api/songs/42/raters/rating-only')) return Promise.resolve({ data: NO_RATERS })
        if (url.startsWith('/api/music/youtube-video')) {
            return Promise.resolve({ data: { videoId: 'yKNxeF4KMsY' } })
        }
        if (url === '/api/albums/2001') {
            return Promise.resolve({ data: { collectionId: 2001, title: 'Parachutes', artist: 'Coldplay', tracks: [] } })
        }
        if (url.startsWith('/api/lists/by-item') || url.includes('/lists?')) return Promise.resolve({ data: [] })
        if (url.startsWith('/api/posts')) return Promise.resolve({ data: { content: [] } })
        return Promise.resolve({ data: {} })
    })
}

const renderSong = (options = {}) => renderWithProviders(<SongDetailPage />, {
    route: options.route ?? '/songs/1001',
    path: '/songs/:itunesTrackId',
    ...options,
})

describe('SongDetailPage', () => {
    beforeEach(() => {
        api.get.mockReset()
        api.post.mockReset()
        api.put.mockReset()
        api.delete.mockReset()
        clearListSnapshots()
    })

    it('곡 화면을 열기만 해서는 YouTube를 조회하지 않음', async () => {
        mockSongApi()
        renderSong()

        expect(await screen.findByRole('heading', { name: 'Yellow' })).toBeInTheDocument()
        await waitFor(() => expect(api.get).toHaveBeenCalledWith('/api/songs/42/ratings', expect.anything()))

        expect(api.get.mock.calls.filter(([url]) => url.startsWith('/api/music/youtube-video'))).toHaveLength(0)
    })

    it('location.state.track이 DB 곡으로 교체되어도 아티스트·곡명이 같으면 YouTube 조회는 한 번만 호출', async () => {
        // 관찰하자마자 화면에 가까운 것으로 알려 영상 자리까지 내려간 상태를 흉내
        vi.stubGlobal('IntersectionObserver', class {
            constructor(callback) { this.callback = callback }
            observe() { this.callback([{ isIntersecting: true }]) }
            unobserve() {}
            disconnect() {}
        })
        mockSongApi()
        renderSong({
            route: {
                pathname: '/songs/1001',
                state: { track: { trackId: 1001, trackName: 'Yellow', artistName: 'Coldplay' } },
            },
        })

        expect(await screen.findByRole('heading', { name: 'Yellow' })).toBeInTheDocument()
        await waitFor(() => expect(api.get).toHaveBeenCalledWith('/api/songs/42/ratings', expect.anything()))

        expect(await screen.findByRole('heading', { name: '연결된 영상' })).toBeInTheDocument()
        const ytCalls = api.get.mock.calls.filter(([url]) => url.startsWith('/api/music/youtube-video'))
        expect(ytCalls).toHaveLength(1)
    })

    it('좁은 화면은 분포를 눌러 리뷰 화면을 열고, 내 별점은 첫 화면 타일과 리뷰 화면 분포 카드에 하나씩만', async () => {
        setMediaMatches(BELOW_MD, true)
        setMediaMatches(BELOW_LG, true)
        mockSongApi()
        const { events, getLocation } = renderSong()
        const groups = () => screen.getAllByRole('radiogroup', { name: '바로 별점 남기기' })

        await events.click(await screen.findByRole('button', { name: '별점별 리뷰 보기' }))
        expect(getLocation().search).toBe('?tab=reviews')
        expect(groups()).toHaveLength(1)
        expect(groups()[0].closest('.lg\\:hidden')).not.toBeNull()

        await events.click(screen.getByRole('button', { name: '곡 정보 보기' }))
        await waitFor(() => expect(screen.getByRole('button', { name: '별점별 리뷰 보기' })).toHaveFocus())
        expect(groups()).toHaveLength(1)
    })

    it('로그인 사용자는 히어로 별 1탭으로 즉시 평점을 남기고 되돌리기로 취소', async () => {
        mockSongApi()
        api.post.mockResolvedValueOnce({ data: { id: 88, rating: 4, headline: '', comment: '' } })
        api.delete.mockResolvedValueOnce({})
        const { events } = renderSong({ user: { id: 1, username: 'me' } })

        const ratingGroup = await screen.findByRole('radiogroup', { name: '바로 별점 남기기' })
        await events.click(within(ratingGroup).getByRole('radio', { name: '4점' }))

        await waitFor(() => expect(api.post).toHaveBeenCalledWith('/api/reviews', expect.objectContaining({
            itunesTrackId: 1001,
            rating: 4,
        })))
        expect(await screen.findAllByText('4점으로 평가했습니다.')).not.toHaveLength(0)

        await events.click(screen.getByRole('button', { name: '되돌리기' }))
        await waitFor(() => expect(api.delete).toHaveBeenCalledWith('/api/reviews/88'))
        expect(await screen.findByText('별점 기록을 되돌렸습니다.')).toBeInTheDocument()
    })

    it('나중에 듣기에 담은 곡을 별로 평가하면 빠졌다고 알리고, 되돌리면 다시 담은 뒤 평가를 지움', async () => {
        mockSongApi()
        api.post.mockResolvedValueOnce({ data: { id: 88, rating: 4, headline: '', comment: '', removedFromListenLater: true } })
        api.put.mockResolvedValueOnce({})
        api.delete.mockResolvedValueOnce({})
        const { events } = renderSong({ user: { id: 1, username: 'me' } })

        const ratingGroup = await screen.findByRole('radiogroup', { name: '바로 별점 남기기' })
        await events.click(within(ratingGroup).getByRole('radio', { name: '4점' }))
        expect(await screen.findAllByText('4점으로 평가했습니다. 나중에 듣기에서도 뺐습니다.')).not.toHaveLength(0)

        await events.click(screen.getByRole('button', { name: '되돌리기' }))
        await waitFor(() => expect(api.delete).toHaveBeenCalledWith('/api/reviews/88'))
        expect(api.put).toHaveBeenCalledWith('/api/users/me/listen-later/song/1001')
        expect(api.put.mock.invocationCallOrder[0]).toBeLessThan(api.delete.mock.invocationCallOrder[0])
    })

    it('되돌리기가 실패하면 오류 토스트로 알리고 내 별점·집계를 서버 값으로 다시 받음', async () => {
        const server = { myReview: null }
        mockSongApi()
        const fallback = api.get.getMockImplementation()
        api.get.mockImplementation((url, config) => {
            if (url === '/api/songs/42/status') {
                return Promise.resolve({ data: { liked: false, listenLater: false, reviewed: Boolean(server.myReview), myReview: server.myReview, listenCount: 0 } })
            }
            return fallback(url, config)
        })
        api.post.mockImplementationOnce(() => {
            server.myReview = { id: 88, rating: 4, headline: '', comment: '' }
            return Promise.resolve({ data: server.myReview })
        })
        api.delete.mockRejectedValueOnce(Object.assign(new Error('Network Error'), { code: 'ERR_NETWORK' }))
        const { events } = renderSong({ user: { id: 1, username: 'me' } })
        const calls = (url) => api.get.mock.calls.filter(([called]) => called === url).length

        const ratingGroup = await screen.findByRole('radiogroup', { name: '바로 별점 남기기' })
        await events.click(within(ratingGroup).getByRole('radio', { name: '4점' }))
        expect(await screen.findAllByText('4점으로 평가했습니다.')).not.toHaveLength(0)
        await waitFor(() => expect(screen.getByRole('button', { name: '되돌리기' })).toBeEnabled())
        const statusBefore = calls('/api/songs/42/status')
        const ratingsBefore = calls('/api/songs/42/ratings')

        await events.click(screen.getByRole('button', { name: '되돌리기' }))

        await waitFor(() => expect(api.delete).toHaveBeenCalledWith('/api/reviews/88'))
        expect(await screen.findByRole('alert')).toHaveTextContent('별점을 되돌리지 못했습니다. 잠시 후 다시 시도해 주세요.')
        expect(screen.queryByText('별점 기록을 되돌렸습니다.')).not.toBeInTheDocument()
        await waitFor(() => expect(calls('/api/songs/42/status')).toBeGreaterThan(statusBefore))
        await waitFor(() => expect(calls('/api/songs/42/ratings')).toBeGreaterThan(ratingsBefore))
        expect(within(ratingGroup).getByRole('radio', { name: '4점' })).toBeChecked()
    })

    it('리뷰 화면에서 인기순으로 바꾸면 sort=likes로 리뷰를 다시 조회', async () => {
        mockSongApi()
        const { events } = renderSong()

        await screen.findByRole('heading', { name: 'Yellow' })
        await events.click(await screen.findByRole('button', { name: '인기 리뷰 모두 보기' }))
        // 정렬은 화면 전환이 아니라 다른 정렬 화면과 같은 radiogroup
        expect(screen.queryByRole('tablist', { name: '리뷰 정렬' })).toBeNull()
        await events.click(within(screen.getByRole('radiogroup', { name: '리뷰 정렬' })).getByRole('radio', { name: '인기순' }))

        await waitFor(() => expect(api.get).toHaveBeenCalledWith(
            '/api/reviews?songId=42&hasText=true&sort=likes',
            expect.objectContaining({ params: { page: 0, size: 20 } }),
        ))
    })

    it('키보드로 별점을 고르는 동안에는 저장하지 않고 Enter에서 한 번 저장하며 초점 유지', async () => {
        mockSongApi()
        api.post.mockResolvedValue({ data: { id: 88, rating: 4.5, headline: '', comment: '' } })
        const { events } = renderSong({ user: { id: 1, username: 'me' } })

        const ratingGroup = await screen.findByRole('radiogroup', { name: '바로 별점 남기기' })
        const first = within(ratingGroup).getByRole('radio', { name: '0.5점' })
        await waitFor(() => expect(first).toBeEnabled())
        first.focus()
        await events.keyboard('{ArrowLeft}{ArrowLeft}')
        expect(api.post).not.toHaveBeenCalled()

        await events.keyboard('{Enter}')
        await waitFor(() => expect(api.post).toHaveBeenCalledTimes(1))
        expect(api.post).toHaveBeenCalledWith('/api/reviews', expect.objectContaining({ rating: 4.5 }))
        await waitFor(() => expect(ratingGroup).not.toHaveAttribute('aria-busy'))
        expect(within(ratingGroup).getByRole('radio', { name: '4.5점' })).toHaveFocus()
    })

    it('비로그인 사용자가 히어로 별을 누르면 로그인 화면으로 이동', async () => {
        mockSongApi()
        const { events, getLocation } = renderSong()

        const ratingGroup = await screen.findByRole('radiogroup', { name: '바로 별점 남기기' })
        await events.click(within(ratingGroup).getByRole('radio', { name: '3.5점' }))

        expect(getLocation().pathname).toBe('/login')
        expect(getLocation().state.from.pathname).toBe('/songs/1001')
        expect(getLocation().state.resume).toEqual({ title: 'Yellow', cover: 'https://example.test/cover.jpg', rating: 3.5 })
        expect(api.post).not.toHaveBeenCalled()
    })

    it.each([
        ['이동 상태', { pathname: '/songs/1001', state: { backLabel: '순위', resumeRating: 3.5 } }, { backLabel: '순위' }],
        ['돌아온 주소', '/songs/1001?rate=3.5', {}],
    ])('로그인하고 돌아오면 %s의 별점을 평가 창에 채워 열고 저장은 하지 않음', async (_name, route, state) => {
        mockSongApi()
        const { events, getLocation } = renderSong({ route, user: { id: 1, username: 'me' } })

        const dialog = within(await screen.findByRole('dialog'))
        expect(dialog.getByRole('heading', { name: '평가 남기기' })).toBeInTheDocument()
        expect(dialog.getByRole('radio', { name: '3.5점' })).toBeChecked()
        expect(api.post).not.toHaveBeenCalled()
        // 새로고침이나 뒤로 가기로 다시 열리지 않음
        await waitFor(() => expect(getLocation().state).toEqual(state))
        expect(getLocation().search).toBe('')

        await events.click(dialog.getByRole('button', { name: '닫기' }))
        await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
    })

    it.each([
        ['좋아요', /^좋아요/, '로그인하면 이 곡에 좋아요를 남길 수 있습니다.'],
        ['리스트에 담기', '리스트에 담기', '로그인하면 이 곡을 리스트에 담을 수 있습니다.'],
        ['나중에 듣기', '나중에 듣기', '로그인하면 이 곡을 나중에 듣기에 담을 수 있습니다.'],
        ['들은 날 기록', '들은 날 기록', '로그인하면 들은 날을 기록할 수 있습니다.'],
        ['리뷰 좋아요', /^좋아요/, '로그인하면 이 리뷰에 좋아요를 남길 수 있습니다.'],
    ])('비로그인이 %s를 누르면 이유를 들고 로그인 화면으로 가고 이어 할 평가는 넘기지 않음', async (action, name, message) => {
        mockSongApi()
        const { events, getLocation } = renderSong()
        await screen.findByText('명곡')

        if (action === '들은 날 기록') await events.click(screen.getByRole('button', { name: '동작 더 보기' }))
        const scope = action === '리뷰 좋아요' ? within(screen.getByText('명곡').closest('article')) : screen
        await events.click(scope.getAllByRole('button', { name })[0])

        expect(getLocation().pathname).toBe('/login')
        expect(getLocation().state.from.pathname).toBe('/songs/1001')
        expect(getLocation().state.prompt).toEqual({ title: 'Yellow', cover: SONG.imageUrl, message })
        expect(getLocation().state.resume).toBeUndefined()
        expect(api.post).not.toHaveBeenCalled()
    })

    it('돌아왔을 때 이미 남긴 평가가 있으면 수정 창에 새로 고른 별점을 채움', async () => {
        mockSongApi({ '/api/songs/42/status': { data: { liked: false, listenLater: false, reviewed: true, myReview: { id: 9, rating: 2, headline: '', comment: '예전 감상' }, listenCount: 1 } } })
        renderSong({ route: { pathname: '/songs/1001', state: { resumeRating: 4 } }, user: { id: 1, username: 'me' } })

        const dialog = within(await screen.findByRole('dialog'))
        expect(dialog.getByRole('heading', { name: '평가 수정' })).toBeInTheDocument()
        expect(dialog.getByRole('radio', { name: '4점' })).toBeChecked()
        expect(dialog.getByDisplayValue('예전 감상')).toBeInTheDocument()
    })
})

const pageReview = (id, headline) => ({
    id,
    rating: 4,
    headline,
    comment: `${headline} 본문`,
    username: `listener${id}`,
    likeCount: 0,
    liked: false,
    createdAt: '2026-12-01T10:00:00',
})

const deferred = () => {
    let resolve
    let reject
    const promise = new Promise((res, rej) => {
        resolve = res
        reject = rej
    })
    return { promise, resolve, reject }
}

// 리뷰 화면 목록 요청(page·size를 params로 보내는 요청)만 가로채고 나머지는 기본 응답
const mockReviewPages = (handler, overrides) => {
    mockSongApi(overrides)
    const fallback = api.get.getMockImplementation()
    api.get.mockImplementation((url, config) => {
        if (url.startsWith('/api/reviews?songId=42&hasText=true&sort=') && config?.params) {
            const query = new URLSearchParams(url.split('?')[1])
            return handler(query.get('sort'), config.params.page, query.get('rating'))
        }
        return fallback(url, config)
    })
}

const page = (content, last) => Promise.resolve({ data: { content, page: 0, size: 20, last } })

const listCallsFor = (listUrl) => api.get.mock.calls
    .filter(([url, config]) => url === listUrl && config?.params)
    .map(([, config]) => config.params)

const listCalls = (sort) => listCallsFor(`/api/reviews?songId=42&hasText=true&sort=${sort}`)

// 4점 10명·3점 15명. 첫 페이지(20개)만으로는 4점 리뷰가 안 보일 수 있는 곡
const SPLIT_RATINGS = {
    '/api/songs/42/ratings': {
        data: { reviewCount: 25, writtenReviewCount: 25, averageRating: 3.4, distribution: [{ rating: 4, count: 10 }, { rating: 3, count: 15 }] },
    },
}

function HistoryButtons() {
    const navigate = useNavigate()
    return (
        <>
            <button type="button" onClick={() => navigate(-1)}>브라우저 뒤로</button>
            <button type="button" onClick={() => navigate(1)}>브라우저 앞으로</button>
        </>
    )
}

describe('SongDetailPage 리뷰 화면 전환 시 스크롤', () => {
    let scroll

    beforeEach(() => {
        api.get.mockReset()
        clearListSnapshots()
        clearScrollPositions()
        scroll = mockPageScroll({ bodyTop: 500 })
    })

    afterEach(() => scroll.restore())

    const renderAt = async (y, route = '/songs/1001') => {
        mockReviewPages(() => page([pageReview(31, '첫 페이지 리뷰')], true))
        const { events } = renderWithProviders(<><ScrollManager /><SongDetailPage /><HistoryButtons /></>, { route, path: '/songs/:itunesTrackId' })
        await screen.findByRole('heading', { level: 1, name: 'Yellow' })
        const more = route.includes('tab=reviews') ? null : await screen.findByRole('button', { name: '인기 리뷰 모두 보기' })
        act(() => window.scrollTo(0, y))
        scroll.calls.length = 0
        return { events, more }
    }

    // 본문 시작 500px에서 여백 16px만큼 위. jsdom에는 scroll-padding이 없음
    const BODY_Y = 484

    it.each([[false, 'smooth'], [true, 'auto']])('본문 시작이 지나가 있으면 리뷰 화면을 열 때 본문 시작으로 맞춤(움직임 줄이기 %s)', async (reduced, behavior) => {
        setReducedMotion(reduced)
        const { events, more } = await renderAt(900)

        await events.click(more)
        await waitFor(() => expect(scroll.calls).toEqual([{ top: BODY_Y, behavior }]))
    })

    it("'곡 정보 보기'는 본문 시작으로, 브라우저 뒤로 가기는 보던 위치로 돌아옴", async () => {
        const { events, more } = await renderAt(900)

        await events.click(more)
        await events.click(await screen.findByRole('button', { name: '곡 정보 보기' }))
        await screen.findByRole('heading', { level: 3, name: '인기 리뷰' })
        expect(window.scrollY).toBe(BODY_Y)

        act(() => window.scrollTo(0, 900))
        await events.click(screen.getByRole('button', { name: '인기 리뷰 모두 보기' }))
        await screen.findByRole('button', { name: '곡 정보 보기' })
        await events.click(screen.getByRole('button', { name: '브라우저 뒤로' }))
        await screen.findByRole('heading', { level: 3, name: '인기 리뷰' })
        expect(window.scrollY).toBe(900)
    })

    it('본문 시작이 보이는 동안은 열고 닫아도 위치를 옮기지 않음', async () => {
        const { events, more } = await renderAt(300)

        await events.click(more)
        await events.click(await screen.findByRole('button', { name: '곡 정보 보기' }))
        await screen.findByRole('heading', { level: 3, name: '인기 리뷰' })
        expect(scroll.calls.every(({ top }) => top === 300)).toBe(true)
        expect(window.scrollY).toBe(300)
    })

    it('주소로 바로 들어온 리뷰 화면에서 나갈 때도 본문 시작으로 맞춤', async () => {
        const { events } = await renderAt(900, '/songs/1001?tab=reviews')

        await events.click(await screen.findByRole('button', { name: '곡 정보 보기' }))
        await waitFor(() => expect(scroll.calls).toEqual([{ top: BODY_Y, behavior: 'smooth' }]))
    })
})

describe('SongDetailPage 리뷰 화면', () => {
    beforeEach(() => {
        api.get.mockReset()
        api.post.mockReset()
        api.delete.mockReset()
        clearListSnapshots()
    })

    const openReviews = async (events) => {
        await screen.findByRole('heading', { level: 1, name: 'Yellow' })
        await events.click(await screen.findByRole('button', { name: '인기 리뷰 모두 보기' }))
    }

    it('머리는 별점만 남긴 것까지 센 평가 수, 리뷰 화면 제목은 글 있는 리뷰 수이고 목록은 hasText로 받음', async () => {
        mockReviewPages(() => page([pageReview(31, '글이 있는 리뷰')], true), {
            '/api/songs/42/ratings': { data: { reviewCount: 25, writtenReviewCount: 4, averageRating: 3.4, distribution: [{ rating: 4, count: 10 }, { rating: 3, count: 15 }] } },
        })
        const { events } = renderSong()

        expect(await screen.findByText(/평가 25개/)).toBeInTheDocument()
        await openReviews(events)
        expect(screen.getByRole('heading', { level: 2, name: 'Yellow 리뷰 4' })).toBeInTheDocument()
        // 곡 이름은 바로 위 머리에 보이므로 화면에는 숨기고 읽는 이름에만 남김
        expect(within(screen.getByRole('heading', { level: 2, name: 'Yellow 리뷰 4' })).getByText('Yellow')).toHaveClass('sr-only')
        expect(await screen.findByText('글이 있는 리뷰')).toBeInTheDocument()
        expect(listCalls('latest')[0]).toEqual({ page: 0, size: 20 })
    })

    it('첫 화면에서는 리뷰 화면 목록을 받지 않고 모두 보기로 열 때 받음', async () => {
        mockReviewPages(() => page([pageReview(31, '첫 페이지 리뷰')], true))
        const { events } = renderSong()

        await screen.findByRole('heading', { level: 1, name: 'Yellow' })
        expect(await screen.findByText('명곡')).toBeInTheDocument()
        expect(listCalls('latest')).toEqual([])
        await openReviews(events)
        expect(await screen.findByText('첫 페이지 리뷰')).toBeInTheDocument()
        expect(listCalls('latest')).toEqual([{ page: 0, size: 20 }])
    })

    it("탭 없이 '모두 보기'가 인기 리뷰 카드 바로 위에서 리뷰 화면을 열고, '곡 정보 보기'로 돌아옴", async () => {
        mockReviewPages(() => page([pageReview(31, '첫 페이지 리뷰')], true))
        const { events, getLocation } = renderSong()

        const card = await screen.findByText('명곡')
        const more = screen.getByRole('button', { name: '인기 리뷰 모두 보기' })
        const mine = screen.getByRole('heading', { level: 3, name: '내 별점' })
        expect(screen.getByRole('heading', { level: 3, name: '인기 리뷰' })).toBeInTheDocument()
        expect(mine.compareDocumentPosition(more) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
        expect(more.compareDocumentPosition(card) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
        expect(screen.queryByRole('button', { name: '평가 및 리뷰 모두 보기' })).toBeNull()

        expect(screen.queryByRole('tab')).toBeNull()

        await events.click(more)
        expect(await screen.findByText('첫 페이지 리뷰')).toBeInTheDocument()
        expect(getLocation().search).toBe('?tab=reviews')

        await events.click(screen.getByRole('button', { name: '곡 정보 보기' }))
        expect(await screen.findByRole('heading', { level: 3, name: '인기 리뷰' })).toBeInTheDocument()
        expect(getLocation().search).toBe('')
    })

    it('리뷰 화면을 열면 제목에, 닫거나 뒤로 가면 열었던 단추나 막대에 초점', async () => {
        mockReviewPages(() => page([pageReview(31, '첫 페이지 리뷰')], true), SPLIT_RATINGS)
        const { events } = renderWithProviders(<><SongDetailPage /><HistoryButtons /></>, { route: '/songs/1001', path: '/songs/:itunesTrackId' })
        await openReviews(events)
        expect(await screen.findByRole('heading', { level: 2, name: 'Yellow 리뷰 25' })).toHaveFocus()

        await events.click(screen.getByRole('button', { name: '곡 정보 보기' }))
        await waitFor(() => expect(screen.getByRole('button', { name: '인기 리뷰 모두 보기' })).toHaveFocus())

        await events.click(screen.getByRole('button', { name: '4점 10명' }))
        expect(await screen.findByRole('heading', { level: 2, name: 'Yellow 4점 리뷰 1' })).toHaveFocus()
        await events.click(screen.getByRole('button', { name: '브라우저 뒤로' }))
        await waitFor(() => expect(screen.getByRole('button', { name: '4점 10명' })).toHaveFocus())

        await events.click(screen.getByRole('button', { name: '브라우저 앞으로' }))
        expect(await screen.findByRole('heading', { level: 2, name: 'Yellow 4점 리뷰 1' })).toHaveFocus()
    })

    it('리뷰 화면에서는 문서 제목도 곡 이름과 리뷰이고, 첫 화면으로 돌아오면 원래 제목', async () => {
        mockReviewPages(() => page([pageReview(31, '첫 페이지 리뷰')], true))
        const { events } = renderSong()
        await openReviews(events)
        await waitFor(() => expect(document.title).toBe('Yellow 리뷰 · Wavespace'))

        await events.click(screen.getByRole('button', { name: '곡 정보 보기' }))
        await waitFor(() => expect(document.title).toBe('Yellow · Coldplay · Wavespace'))
    })

    it('주소로 바로 들어온 리뷰 화면은 초점을 옮기지 않고, 나갈 때는 평가 및 리뷰 제목에 초점', async () => {
        mockReviewPages(() => page([pageReview(31, '첫 페이지 리뷰')], true))
        const { events } = renderSong({ route: '/songs/1001?tab=reviews' })
        expect(await screen.findByText('첫 페이지 리뷰')).toBeInTheDocument()
        expect(document.body).toHaveFocus()

        await events.click(screen.getByRole('button', { name: '곡 정보 보기' }))
        await waitFor(() => expect(screen.getByRole('heading', { level: 2, name: '평가 및 리뷰' })).toHaveFocus())
    })

    it('리뷰 화면에서 로그인하러 가면 첫 화면에서 열었다는 표시는 넘기지 않음', async () => {
        mockReviewPages(() => page([pageReview(31, '첫 페이지 리뷰')], true))
        const { events, getLocation } = renderSong()
        await openReviews(events)
        await screen.findByText('첫 페이지 리뷰')

        const ratingGroup = screen.getByRole('radiogroup', { name: '바로 별점 남기기' })
        await events.click(within(ratingGroup).getByRole('radio', { name: '3.5점' }))
        expect(getLocation().pathname).toBe('/login')
        expect(getLocation().state.from).toMatchObject({ pathname: '/songs/1001', search: '?tab=reviews', state: null })
    })

    it('?tab=reviews 주소로 바로 들어오면 목록을 받고, 돌아갈 기록이 없어도 곡 정보로 나갈 수 있음', async () => {
        mockReviewPages(() => page([pageReview(31, '첫 페이지 리뷰')], true))
        const { events, getLocation } = renderSong({ route: '/songs/1001?tab=reviews' })

        expect(await screen.findByText('첫 페이지 리뷰')).toBeInTheDocument()
        await events.click(screen.getByRole('button', { name: '곡 정보 보기' }))
        expect(await screen.findByRole('heading', { level: 2, name: '평가 및 리뷰' })).toBeInTheDocument()
        expect(getLocation().search).toBe('')

        // 닫으면서 바뀐 기록에서도 뒤로는 앱 밖이 아니라 음악으로
        await events.click(screen.getByRole('button', { name: '음악' }))
        expect(getLocation().pathname).toBe('/songs')
    })

    it('앱 안의 링크로 리뷰 화면에 바로 들어왔으면 닫아도 뒤로 단추 이름을 유지하고 온 곳으로 돌아감', async () => {
        mockReviewPages(() => page([pageReview(31, '첫 페이지 리뷰')], true))
        const { events, getLocation } = renderWithProviders(
            <Routes>
                <Route path="/board/3" element={<Link to="/songs/1001?tab=reviews" state={{ backLabel: '게시글' }}>곡으로</Link>} />
                <Route path="/songs/:itunesTrackId" element={<SongDetailPage />} />
            </Routes>,
            { route: '/board/3' },
        )
        await events.click(screen.getByRole('link', { name: '곡으로' }))
        await events.click(await screen.findByRole('button', { name: '곡 정보 보기' }))
        expect(getLocation().state).toEqual({ backLabel: '게시글' })

        await events.click(screen.getByRole('button', { name: '게시글' }))
        expect(getLocation().pathname).toBe('/board/3')
    })

    it.each([
        ['글 리뷰가 0개', { writtenReviewCount: 0 }],
        ['글 리뷰 수를 모름', {}],
    ])('%s: 막대를 누르면 리뷰 화면에 별점만 남긴 사람이 바로 보임', async (_, counts) => {
        mockReviewPages(() => page([], true), {
            '/api/songs/42/ratings': { data: { reviewCount: 2, ...counts, averageRating: 2.5, distribution: [{ rating: 1, count: 1 }, { rating: 4, count: 1 }] } },
            '/api/songs/42/raters/rating-only?rating=4&size=10': { data: { ...NO_RATERS, lead: rater(7, '밤편지'), totalCount: 1, content: [rater(7, '밤편지')] } },
            '/api/songs/42/raters/rating-only?size=10': { data: { ...NO_RATERS, lead: rater(7, '밤편지'), totalCount: 2, content: [rater(7, '밤편지'), { ...rater(8, 'listener'), rating: 1 }] } },
        })
        const { events, getLocation } = renderSong()

        await events.click(await screen.findByRole('button', { name: '4점 1명' }))
        expect(getLocation().search).toBe('?tab=reviews&rating=4')
        expect(await screen.findByRole('heading', { level: 3, name: '별점만 남긴 사람 1' })).toBeInTheDocument()
        expect(screen.getByRole('link', { name: '밤편지' })).toHaveAttribute('href', '/users/7')
        expect(screen.queryByText('4점 리뷰가 없습니다')).toBeNull()

        await events.click(screen.getByRole('button', { name: '4점 필터 해제' }))
        expect(await screen.findByText('아직 리뷰가 없습니다')).toBeInTheDocument()
        expect(await screen.findByRole('heading', { level: 3, name: '별점만 남긴 사람 2' })).toBeInTheDocument()
        expect(screen.getAllByRole('img', { name: /^5점 만점에 (1|4)점$/ }).length).toBeGreaterThanOrEqual(2)
    })

    it('모두 보기로 들어간 리뷰 화면에서도 별점만 남긴 사람을 모든 별점에서 보이고, 첫 화면에서는 요청하지 않음', async () => {
        const all = '/api/songs/42/raters/rating-only?size=10'
        mockReviewPages(() => page([pageReview(31, '전체 첫 리뷰')], true), {
            '/api/songs/42/ratings': { data: { ...SPLIT_RATINGS['/api/songs/42/ratings'].data, writtenReviewCount: 17 } },
            [all]: { data: { ...NO_RATERS, lead: rater(7, '밤편지'), totalCount: 8, content: [rater(7, '밤편지')] } },
        })
        const { events } = renderSong()

        const more = await screen.findByRole('button', { name: '인기 리뷰 모두 보기' })
        expect(api.get.mock.calls.some(([url]) => url.includes('/raters/rating-only'))).toBe(false)
        await events.click(more)
        expect(await screen.findByText('전체 첫 리뷰')).toBeInTheDocument()
        expect(await screen.findByRole('button', { name: '밤편지님 외 7명이 별점만 남겼습니다' })).toBeInTheDocument()
        expect(api.get.mock.calls.filter(([url]) => url === all)).toHaveLength(1)
    })

    it('첫 페이지를 보여 주고, 더 보기를 누르면 불러오는 동안 표시한 뒤 다음 페이지를 이어 붙임', async () => {
        const second = deferred()
        mockReviewPages((sort, pageNumber) => (pageNumber === 0
            ? page([pageReview(31, '첫 페이지 리뷰')], false)
            : second.promise))
        const { events } = renderSong()

        await openReviews(events)
        expect(await screen.findByText('첫 페이지 리뷰')).toBeInTheDocument()
        await events.click(screen.getByRole('button', { name: '더 보기' }))

        expect(screen.getByRole('button', { name: '불러오는 중' })).toBeDisabled()
        expect(listCalls('latest')).toEqual([{ page: 0, size: 20 }, { page: 1, size: 20 }])

        second.resolve({ data: { content: [pageReview(30, '둘째 페이지 리뷰')], page: 1, size: 20, last: true } })
        expect(await screen.findByText('둘째 페이지 리뷰')).toBeInTheDocument()
        expect(screen.getByText('첫 페이지 리뷰')).toBeInTheDocument()
        expect(screen.queryByRole('button', { name: '더 보기' })).not.toBeInTheDocument()
    })

    it('정렬을 바꾸면 이어 붙인 목록을 버리고 그 정렬의 첫 페이지부터 다시 조회', async () => {
        mockReviewPages((sort, pageNumber) => {
            if (sort === 'likes') return page([pageReview(40, '인기순 첫 리뷰')], true)
            return pageNumber === 0
                ? page([pageReview(31, '최신순 첫 리뷰')], false)
                : page([pageReview(30, '최신순 둘째 리뷰')], true)
        })
        const { events } = renderSong()

        await openReviews(events)
        await events.click(await screen.findByRole('button', { name: '더 보기' }))
        expect(await screen.findByText('최신순 둘째 리뷰')).toBeInTheDocument()

        await events.click(screen.getByRole('radio', { name: '인기순' }))

        expect(await screen.findByText('인기순 첫 리뷰')).toBeInTheDocument()
        expect(screen.queryByText('최신순 첫 리뷰')).not.toBeInTheDocument()
        expect(screen.queryByText('최신순 둘째 리뷰')).not.toBeInTheDocument()
        expect(listCalls('likes')).toEqual([{ page: 0, size: 20 }])
    })

    it('이어 받기에 실패하면 받은 리뷰는 두고 그 자리에서 다시 시도', async () => {
        let failNext = true
        mockReviewPages((sort, pageNumber) => {
            if (pageNumber === 0) return page([pageReview(31, '첫 페이지 리뷰')], false)
            if (failNext) {
                failNext = false
                return Promise.reject(Object.assign(new Error('Network Error'), { code: 'ERR_NETWORK' }))
            }
            return page([pageReview(30, '둘째 페이지 리뷰')], true)
        })
        const { events } = renderSong()

        await openReviews(events)
        await events.click(await screen.findByRole('button', { name: '더 보기' }))

        expect(await screen.findByText('리뷰를 더 불러오지 못했습니다.')).toBeInTheDocument()
        expect(screen.getByText('첫 페이지 리뷰')).toBeInTheDocument()
        expect(screen.queryByRole('button', { name: '더 보기' })).not.toBeInTheDocument()

        await events.click(screen.getByRole('button', { name: '다시 시도' }))

        expect(await screen.findByText('둘째 페이지 리뷰')).toBeInTheDocument()
        expect(screen.queryByText('리뷰를 더 불러오지 못했습니다.')).not.toBeInTheDocument()
        expect(listCalls('latest')).toEqual([{ page: 0, size: 20 }, { page: 1, size: 20 }, { page: 1, size: 20 }])
    })

    const withMine = (myReview) => ({
        '/api/songs/42/status': { data: { liked: false, listenLater: false, reviewed: true, myReview, listenCount: 0 } },
    })

    it('별점만 남긴 평가는 리뷰 화면에 카드로 세우지 않고 감상을 더하라고 안내', async () => {
        mockReviewPages(() => page([], true), withMine({ id: 9, rating: 4, headline: '', comment: '', username: 'me' }))
        const { events } = renderSong({ user: { id: 1, username: 'me' } })

        await openReviews(events)
        expect(await screen.findByText('남긴 별점에 감상을 더하면 첫 리뷰가 됩니다.')).toBeInTheDocument()
        expect(screen.queryByRole('article')).toBeNull()
        expect(screen.queryByText('내 리뷰')).toBeNull()
        expect(screen.getByText('4점으로 평가했습니다.')).toBeInTheDocument()
    })

    it('글이 있는 내 리뷰는 정렬과 상관없이 맨 앞에 한 번만, 이름 옆 표시로 구분', async () => {
        const mine = { ...pageReview(9, '내가 쓴 리뷰'), username: 'me' }
        mockReviewPages(() => page([pageReview(31, '남이 쓴 리뷰'), mine], true), withMine(mine))
        const { events } = renderSong({ user: { id: 1, username: 'me' } })

        await openReviews(events)
        await screen.findByText('남이 쓴 리뷰')
        const cards = screen.getAllByRole('article')
        expect(cards).toHaveLength(2)
        expect(within(cards[0]).getByText('내가 쓴 리뷰')).toBeInTheDocument()
        expect(within(cards[0]).getByText('내 리뷰')).toBeInTheDocument()
        expect(within(cards[1]).queryByText('내 리뷰')).toBeNull()
    })

    it('평점을 새로 남기면 더 보기로 읽은 범위를 처음부터 다시 받아 경계가 밀려도 중복·누락 없음', async () => {
        let created = false
        mockReviewPages((sort, pageNumber) => {
            // 내 리뷰가 맨 앞에 생기면 다른 리뷰가 한 칸씩 뒤로 밀림
            const all = [
                ...(created ? [pageReview(88, '')] : []),
                pageReview(33, '리뷰 셋'),
                pageReview(32, '리뷰 둘'),
                pageReview(31, '리뷰 하나'),
            ]
            // 경계가 밀리는 상황을 적은 수로 재현하려고 응답 쪽에서 두 건씩 나눔
            const size = 2
            const content = all.slice(pageNumber * size, pageNumber * size + size)
            return page(content, (pageNumber + 1) * size >= all.length)
        })
        api.post.mockImplementation(() => {
            created = true
            return Promise.resolve({ data: { id: 88, rating: 4, headline: '', comment: '', username: 'me' } })
        })
        const { events } = renderSong({ user: { id: 1, username: 'me' } })

        await openReviews(events)
        expect(await screen.findByText('리뷰 셋')).toBeInTheDocument()
        await events.click(screen.getByRole('button', { name: '더 보기' }))
        expect(await screen.findByText('리뷰 하나')).toBeInTheDocument()

        const ratingGroup = screen.getByRole('radiogroup', { name: '바로 별점 남기기' })
        await waitFor(() => expect(within(ratingGroup).getByRole('radio', { name: '4점' })).toBeEnabled())
        await events.click(within(ratingGroup).getByRole('radio', { name: '4점' }))

        await waitFor(() => expect(listCalls('latest')).toEqual([
            { page: 0, size: 20 },
            { page: 1, size: 20 },
            { page: 0, size: 20 },
            { page: 1, size: 20 },
        ]))
        for (const headline of ['리뷰 셋', '리뷰 둘', '리뷰 하나']) {
            expect(await screen.findAllByText(headline)).toHaveLength(1)
        }
    })
})

describe('SongDetailPage 별점 필터', () => {
    beforeEach(() => {
        api.get.mockReset()
        api.post.mockReset()
        api.delete.mockReset()
        clearListSnapshots()
    })

    // 리뷰 화면에는 같은 막대가 위쪽 카드(lg 미만)와 옆 칸(lg부터)에 있고 CSS로 한쪽만 보임
    const sideBar = async (name) => within(await screen.findByRole('complementary')).findByRole('button', { name })
    const topCard = () => within(screen.getAllByRole('heading', { level: 2, name: '별점 분포' }).map((title) => title.closest('.lg\\:hidden')).find(Boolean))

    it('첫 화면 분포에서 별점을 누르면 그 별점만 서버에서 첫 페이지부터 받고 더 보기도 그 안에서 이어 받으며, 해제하면 전체로 돌아감', async () => {
        mockReviewPages((sort, pageNumber, rating) => {
            if (rating === '4') {
                return pageNumber === 0
                    ? page([pageReview(51, '4점 첫 리뷰')], false)
                    : page([pageReview(50, '4점 둘째 리뷰')], true)
            }
            return page([pageReview(31, '전체 첫 리뷰')], true)
        }, {
            '/api/songs/42/ratings': { data: { ...SPLIT_RATINGS['/api/songs/42/ratings'].data, writtenReviewCount: 17 } },
            '/api/songs/42/raters/rating-only?rating=4&size=10': { data: { ...NO_RATERS, lead: rater(7, '밤편지'), totalCount: 8, content: [rater(7, '밤편지')] } },
        })
        const { events } = renderSong()

        await screen.findByRole('heading', { level: 1, name: 'Yellow' })
        await events.click(await screen.findByRole('button', { name: '4점 10명' }))

        expect(await screen.findByText('4점 첫 리뷰')).toBeInTheDocument()
        expect(await screen.findByRole('button', { name: '밤편지님 외 7명이 별점만 남겼습니다' })).toBeInTheDocument()
        expect(screen.getByRole('button', { name: '곡 정보 보기' })).toBeInTheDocument()
        expect(screen.queryByText('전체 첫 리뷰')).not.toBeInTheDocument()
        await events.click(screen.getByRole('button', { name: '더 보기' }))
        expect(await screen.findByText('4점 둘째 리뷰')).toBeInTheDocument()
        expect(listCallsFor('/api/reviews?songId=42&hasText=true&sort=latest&rating=4')).toEqual([{ page: 0, size: 20 }, { page: 1, size: 20 }])

        await events.click(screen.getByRole('button', { name: '4점 필터 해제' }))
        expect(await screen.findByText('전체 첫 리뷰')).toBeInTheDocument()
        expect(screen.queryByText(/별점만 남겼습니다/)).toBeNull()
        expect(screen.queryByText('4점 첫 리뷰')).not.toBeInTheDocument()
        expect(screen.queryByText('4점 둘째 리뷰')).not.toBeInTheDocument()
        // 첫 화면의 인기 리뷰는 별도 조회라 필터와 무관하게 처음 한 번만
        expect(api.get.mock.calls.filter(([url]) => url === '/api/reviews?songId=42&hasText=true&sort=likes&size=20')).toHaveLength(1)
    })

    it('좁은 화면은 리뷰 화면 위쪽 낮은 분포로도 별점을 고르고 바꾸고 풂', async () => {
        mockReviewPages((sort, pageNumber, rating) => page([pageReview(31, `${rating ?? '모든'} 별점 리뷰`)], true), SPLIT_RATINGS)
        const { events, getLocation } = renderSong({ route: '/songs/1001?tab=reviews' })

        expect(await screen.findByText('모든 별점 리뷰')).toBeInTheDocument()
        expect(topCard().getByText(/평가 25$/)).toBeInTheDocument()
        await events.click(topCard().getByRole('button', { name: '4점 10명' }))
        expect(await screen.findByText('4 별점 리뷰')).toBeInTheDocument()
        expect(getLocation().search).toBe('?tab=reviews&rating=4')

        await events.click(topCard().getByRole('button', { name: '3점 15명' }))
        expect(await screen.findByText('3 별점 리뷰')).toBeInTheDocument()
        await events.click(topCard().getByRole('button', { name: '3점 15명' }))
        expect(await screen.findByText('모든 별점 리뷰')).toBeInTheDocument()
        expect(getLocation().search).toBe('?tab=reviews')
    })

    it('팔로우한 사람이 평가했으면 평균 아래에 이름을 보이고, 인기 리뷰에 이미 있으면 인원만', async () => {
        const overrides = {
            '/api/songs/42/ratings': { data: { reviewCount: 2, writtenReviewCount: 1, averageRating: 4, distribution: [{ rating: 4, count: 2 }] } },
            '/api/songs/42/raters/followed': { data: [rater(5, 'listener'), rater(7, '밤편지')] },
            '/api/reviews?songId=42&hasText=true&sort=likes&size=20': { data: { content: [{ ...REVIEWS[0], userId: 5 }], last: true } },
        }
        mockSongApi(overrides)
        const first = renderSong({ user: { username: 'me' } })
        expect((await screen.findByRole('link', { name: '밤편지' })).closest('div')).toHaveTextContent('밤편지님 외 1명이 평가했습니다')
        first.unmount()

        mockSongApi({ ...overrides, '/api/songs/42/raters/followed': { data: [rater(5, 'listener')] } })
        renderSong({ user: { username: 'me' } })
        expect((await screen.findAllByText(/명이 평가했습니다/)).map((node) => node.textContent)).toEqual(['2명이 평가했습니다'])
    })

    it('서버가 0건을 주면 그 별점 빈 상태를 보이고, 정렬을 바꿔도 별점 조건은 유지', async () => {
        mockReviewPages((sort, pageNumber, rating) => (rating
            ? page([], true)
            : page([pageReview(31, `${sort} 전체 리뷰`)], true)), SPLIT_RATINGS)
        const { events } = renderSong()

        await screen.findByRole('heading', { level: 1, name: 'Yellow' })
        await events.click(await screen.findByRole('button', { name: '인기 리뷰 모두 보기' }))
        await events.click(await sideBar('3점 15명'))

        expect(await screen.findByText('3점 리뷰가 없습니다')).toBeInTheDocument()
        expect(screen.getByText('필터를 해제하면 모든 별점의 리뷰를 볼 수 있습니다.')).toBeInTheDocument()
        expect(screen.queryByText(/불러온 리뷰/)).not.toBeInTheDocument()

        await events.click(screen.getByRole('radio', { name: '인기순' }))
        await waitFor(() => expect(listCallsFor('/api/reviews?songId=42&hasText=true&sort=likes&rating=3')).toEqual([{ page: 0, size: 20 }]))
        expect(await screen.findByText('3점 리뷰가 없습니다')).toBeInTheDocument()

        await events.click(screen.getByRole('button', { name: '전체 리뷰 보기' }))
        expect(await screen.findByText('likes 전체 리뷰')).toBeInTheDocument()
        expect(listCalls('likes')).toEqual([{ page: 0, size: 20 }])
    })

    it('응답이 오기 전에 다른 별점을 고르면 늦게 온 이전 별점 결과는 버림', async () => {
        const four = deferred()
        mockReviewPages((sort, pageNumber, rating) => {
            if (rating === '4') return four.promise
            if (rating === '3') return page([pageReview(61, '3점 리뷰')], true)
            return page([pageReview(31, '전체 첫 리뷰')], true)
        }, SPLIT_RATINGS)
        const { events } = renderSong()

        await screen.findByRole('heading', { level: 1, name: 'Yellow' })
        await events.click(await screen.findByRole('button', { name: '인기 리뷰 모두 보기' }))
        await events.click(await sideBar('4점 10명'))
        await events.click(await sideBar('3점 15명'))
        expect(await screen.findByText('3점 리뷰')).toBeInTheDocument()

        await act(async () => {
            four.resolve({ data: { content: [pageReview(51, '늦은 4점 리뷰')], page: 0, size: 20, last: true } })
            await new Promise((resolve) => setTimeout(resolve, 0))
        })
        expect(screen.queryByText('늦은 4점 리뷰')).not.toBeInTheDocument()
        expect(screen.getByText('3점 리뷰')).toBeInTheDocument()
    })

    const heading = (name) => screen.findByRole('heading', { level: 2, name })

    it('필터 중 제목의 수는 분포의 인원이 아니라 끝까지 받은 글 리뷰 수이고, 다 받기 전이나 실패하면 수를 뺌', async () => {
        const second = deferred()
        let third
        mockReviewPages((sort, pageNumber, rating) => {
            if (rating !== '4') return page([pageReview(31, '전체 첫 리뷰')], true)
            if (pageNumber === 0) return page([pageReview(53, '4점 하나'), pageReview(52, '4점 둘')], false)
            if (!third) {
                third = true
                return second.promise
            }
            return page([pageReview(51, '4점 셋')], true)
        }, SPLIT_RATINGS)
        const { events } = renderSong({ route: '/songs/1001?tab=reviews&rating=4' })

        expect(await screen.findByText('4점 하나')).toBeInTheDocument()
        expect(await heading('Yellow 4점 리뷰')).toBeInTheDocument()

        await events.click(screen.getByRole('button', { name: '더 보기' }))
        expect(await heading('Yellow 4점 리뷰')).toBeInTheDocument()
        await act(async () => second.reject(Object.assign(new Error('Network Error'), { code: 'ERR_NETWORK' })))
        expect(await screen.findByText('리뷰를 더 불러오지 못했습니다.')).toBeInTheDocument()
        expect(await heading('Yellow 4점 리뷰')).toBeInTheDocument()

        await events.click(screen.getByRole('button', { name: '다시 시도' }))
        const filtered = await heading('Yellow 4점 리뷰 3')
        // 고른 별점은 알약에만 보이고 제목에서는 읽는 이름에만 남김. 개수는 뮤트 숫자
        expect(within(filtered).getByText('Yellow 4점')).toHaveClass('sr-only')
        expect(within(filtered).getByText('3')).toHaveClass('text-mb-text-2')
        expect(screen.getByRole('button', { name: '4점 필터 해제' })).toHaveTextContent('4점만 보기')

        await events.click(screen.getByRole('button', { name: '4점 필터 해제' }))
        expect(await heading('Yellow 리뷰 25')).toBeInTheDocument()
    })

    it('관리자가 남의 리뷰를 숨겨도 내 평가는 그대로 두고 별점 집계를 다시 받음', async () => {
        const mine = { ...REVIEWS[0], id: 12, username: 'wavespace', headline: '내 감상' }
        mockSongApi({
            '/api/songs/42/status': { data: { liked: false, listenLater: false, reviewed: true, myReview: mine, listenCount: 0 } },
        })
        api.post.mockResolvedValue({})
        const { events } = renderSong({ route: '/songs/1001?tab=reviews', user: { id: 1, username: 'wavespace', role: 'ADMIN' } })
        const row = (await screen.findByText('명곡')).closest('li')
        const summaryCalls = () => api.get.mock.calls.filter(([url]) => url === '/api/songs/42/ratings').length
        const before = summaryCalls()

        await events.click(within(row).getByRole('button', { name: '리뷰 메뉴' }))
        await events.click(screen.getByRole('menuitem', { name: '숨기기' }))
        await events.click(screen.getByRole('button', { name: '숨기기' }))

        expect(api.post).toHaveBeenCalledWith('/api/admin/content/hide', { targetType: 'REVIEW', targetId: 11, note: null })
        await waitFor(() => expect(summaryCalls()).toBeGreaterThan(before))
        expect(screen.getByText('내 감상')).toBeInTheDocument()
    })

    it('내 리뷰도 한 번만 세고, 지우면 제목의 수도 줄어듦', async () => {
        const mine = { ...pageReview(9, '내가 쓴 리뷰'), username: 'me' }
        let deleted = false
        mockReviewPages(() => page([pageReview(31, '남이 쓴 리뷰'), ...(deleted ? [] : [mine])], true), {
            ...SPLIT_RATINGS,
            '/api/songs/42/status': { data: { liked: false, listenLater: false, reviewed: true, myReview: mine, listenCount: 0 } },
        })
        api.delete.mockImplementation(() => {
            deleted = true
            return Promise.resolve({})
        })
        const { events } = renderSong({ route: '/songs/1001?tab=reviews&rating=4', user: { id: 1, username: 'me' } })

        expect(await heading('Yellow 4점 리뷰 2')).toBeInTheDocument()
        await waitFor(() => expect(screen.getAllByRole('article')).toHaveLength(2))
        const card = within(screen.getByText('내가 쓴 리뷰').closest('article'))
        await events.click(card.getByRole('button', { name: '리뷰 메뉴' }))
        await events.click(card.getByRole('menuitem', { name: '삭제' }))
        await events.click(card.getByRole('button', { name: '삭제' }))
        expect(await heading('Yellow 4점 리뷰 1')).toBeInTheDocument()
    })

    it('고른 별점은 주소에 남아 그대로 열리고, 바꾸거나 풀어도 닫으면 첫 화면으로 한 번에 돌아감', async () => {
        mockReviewPages((sort, pageNumber, rating) => page([pageReview(31, `${rating ?? '모든'} 별점 리뷰`)], true), SPLIT_RATINGS)
        const { events, getLocation } = renderSong()

        await events.click(await screen.findByRole('button', { name: '4점 10명' }))
        expect(await screen.findByText('4 별점 리뷰')).toBeInTheDocument()
        expect(getLocation().search).toBe('?tab=reviews&rating=4')

        await events.click(await sideBar('3점 15명'))
        expect(await screen.findByText('3 별점 리뷰')).toBeInTheDocument()
        expect(getLocation().search).toBe('?tab=reviews&rating=3')

        await events.click(screen.getByRole('button', { name: '3점 필터 해제' }))
        expect(await screen.findByText('모든 별점 리뷰')).toBeInTheDocument()
        expect(getLocation().search).toBe('?tab=reviews')

        await events.click(screen.getByRole('button', { name: '곡 정보 보기' }))
        expect(await screen.findByRole('heading', { level: 3, name: '인기 리뷰' })).toBeInTheDocument()
        expect(getLocation().search).toBe('')
    })

    it('쓸 수 없는 별점 주소는 전체 리뷰로 엶', async () => {
        mockReviewPages((sort, pageNumber, rating) => page([pageReview(31, `${rating ?? '모든'} 별점 리뷰`)], true), SPLIT_RATINGS)
        renderSong({ route: '/songs/1001?tab=reviews&rating=4.3' })

        expect(await screen.findByText('모든 별점 리뷰')).toBeInTheDocument()
        expect(await heading('Yellow 리뷰 25')).toBeInTheDocument()
        expect(screen.queryByRole('button', { name: /필터 해제/ })).toBeNull()
    })

    it('별점 주소로 바로 들어와 필터를 풀어도 뒤로 단추는 음악으로 가고, 닫으면 tab과 rating을 모두 뺌', async () => {
        mockReviewPages(() => page([pageReview(31, '리뷰')], true), SPLIT_RATINGS)
        const first = renderSong({ route: '/songs/1001?tab=reviews&rating=4' })
        await first.events.click(await screen.findByRole('button', { name: '곡 정보 보기' }))
        await waitFor(() => expect(first.getLocation().search).toBe(''))
        first.unmount()

        const { events, getLocation } = renderSong({ route: '/songs/1001?tab=reviews&rating=4' })
        await events.click(await screen.findByRole('button', { name: '4점 필터 해제' }))
        await events.click(await screen.findByRole('button', { name: '음악' }))
        expect(getLocation().pathname).toBe('/songs')
    })

    it('필터를 건 채 로그인하러 가면 돌아올 주소에 별점 필터가 남고, 이어 할 평가 별점과 섞이지 않음', async () => {
        mockReviewPages((sort, pageNumber, rating) => page([pageReview(31, `${rating ?? '모든'} 별점 리뷰`)], true), SPLIT_RATINGS)
        const guest = renderSong({ route: '/songs/1001?tab=reviews&rating=4' })
        const ratingGroup = await screen.findByRole('radiogroup', { name: '바로 별점 남기기' })
        await guest.events.click(within(ratingGroup).getByRole('radio', { name: '2.5점' }))
        expect(guest.getLocation().state.from).toMatchObject({ pathname: '/songs/1001', search: '?tab=reviews&rating=4' })
        expect(guest.getLocation().state.resume.rating).toBe(2.5)
        guest.unmount()

        const { getLocation } = renderSong({ route: '/songs/1001?tab=reviews&rating=4&rate=2.5', user: { id: 1, username: 'me' } })
        const dialog = within(await screen.findByRole('dialog'))
        expect(dialog.getByRole('radio', { name: '2.5점' })).toBeChecked()
        await waitFor(() => expect(getLocation().search).toBe('?tab=reviews&rating=4'))
        expect(screen.getByText('4 별점 리뷰')).toBeInTheDocument()
    })
})

describe('SongDetailPage 좋아요', () => {
    beforeEach(() => {
        api.get.mockReset()
        api.post.mockReset()
    })

    it.each([['리뷰 화면', '?tab=reviews'], ['첫 화면', '']])('%s에서 실패하면 머리의 단추 줄 아래 한 곳에만 알리고, 가려졌으면 보이게 스크롤', async (_, search) => {
        mockSongApi()
        api.post.mockRejectedValue(new Error('Network Error'))
        const scrollIntoView = vi.spyOn(Element.prototype, 'scrollIntoView')
        const { events } = renderSong({ route: `/songs/1001${search}`, user: { id: 1, username: 'me' } })

        const button = await screen.findByRole('button', { name: '좋아요 5' })
        await waitFor(() => expect(button).toBeEnabled())
        await events.click(button)

        const alerts = await screen.findAllByRole('alert')
        expect(alerts).toHaveLength(1)
        expect(alerts[0]).toHaveTextContent('좋아요를 반영하지 못했습니다. 잠시 후 다시 시도해 주세요.')
        expect(button.closest('.mb-cover-head')).toContainElement(alerts[0])
        expect(scrollIntoView).toHaveBeenCalledWith({ block: 'nearest', behavior: 'smooth' })
        expect(button).toHaveAttribute('aria-pressed', 'false')
    })
})

describe('SongDetailPage 상태 조회 분리', () => {
    beforeEach(() => {
        api.get.mockReset()
        api.post.mockReset()
        api.put.mockReset()
    })

    // 상태 조회만 응답을 붙잡아 둠
    const holdStatus = () => {
        mockSongApi()
        const fallback = api.get.getMockImplementation()
        const held = {}
        api.get.mockImplementation((url, config) => {
            if (url === '/api/songs/42/status') {
                return new Promise((resolve) => {
                    held.config = config
                    held.resolve = resolve
                })
            }
            return fallback(url, config)
        })
        return held
    }

    it('곡은 상태 응답을 기다리지 않고 그리고, 상태가 오기 전에는 별점·평가·좋아요·나중에 듣기만 잠금', async () => {
        const held = holdStatus()
        renderSong({ user: { id: 1, username: 'me' } })

        expect(await screen.findByRole('heading', { level: 1, name: 'Yellow' })).toBeInTheDocument()
        await waitFor(() => expect(held.resolve).toBeTypeOf('function'))
        const ratingGroup = await screen.findByRole('radiogroup', { name: '바로 별점 남기기' })
        expect(within(ratingGroup).getByRole('radio', { name: '4점' })).toBeDisabled()
        expect(screen.getByRole('button', { name: '평가하기' })).toBeDisabled()
        expect(screen.getByRole('button', { name: '나중에 듣기' })).toBeDisabled()
        expect(screen.getByRole('link', { name: '앨범 보기' })).toBeInTheDocument()

        held.resolve({ data: { liked: true, listenLater: true, reviewed: true, myReview: { id: 9, rating: 4, headline: '', comment: '' }, listenCount: 2 } })

        await waitFor(() => expect(within(ratingGroup).getByRole('radio', { name: '4점' })).toBeEnabled())
        expect(screen.getByRole('button', { name: '내 평가 수정' })).toBeEnabled()
        expect(screen.getByRole('button', { name: '나중에 듣기 해제' })).toBeEnabled()
    })

    // 검색 결과에서 들어와 곡 정보는 이미 있고 곡 조회 결과만 다른 상태. 리뷰 화면이라 옆 칸의 내 별점도 보임
    const renderFromSearch = (lookup, user = { id: 1, username: 'me' }) => {
        mockSongApi()
        const fallback = api.get.getMockImplementation()
        api.get.mockImplementation((url, config) => (/^\/api\/songs\/(itunes\/)?1001$/.test(url) ? lookup() : fallback(url, config)))
        renderSong({
            route: { pathname: '/songs/1001', search: '?tab=reviews', state: { track: { trackId: 1001, trackName: 'Yellow', artistName: 'Coldplay' } } },
            user,
        })
    }
    const pending = () => new Promise(() => {})
    const failWith = (status) => () => Promise.reject(Object.assign(new Error('HTTP error'), { response: { status } }))
    const myStar = () => within(screen.getByRole('radiogroup', { name: '바로 별점 남기기' })).getByRole('radio', { name: '4점' })
    const expectLocked = () => {
        for (const name of [/^좋아요/, '나중에 듣기', '평가하기']) expect(screen.getByRole('button', { name })).toBeDisabled()
        expect(myStar()).toBeDisabled()
    }

    it('검색 결과에서 들어오면 곡을 조회하는 동안 좋아요·나중에 듣기·평가하기·내 별점을 잠금', async () => {
        renderFromSearch(pending)
        expect(await screen.findByRole('heading', { level: 1, name: 'Yellow' })).toBeInTheDocument()
        expectLocked()
    })

    it('곡 조회에 실패해도 같은 단추를 모두 잠금', async () => {
        renderFromSearch(failWith(500))
        expect(await screen.findAllByText('별점 분포를 불러오지 못했습니다.')).not.toHaveLength(0)
        expectLocked()
    })

    it('아직 저장되지 않은 새 곡은 평가와 내 별점을 열어 둠', async () => {
        renderFromSearch(failWith(404))

        await waitFor(() => expect(screen.getByRole('button', { name: '평가하기' })).toBeEnabled())
        expect(myStar()).toBeEnabled()
        expect(screen.getByRole('button', { name: '나중에 듣기' })).toBeEnabled()
    })

    // 같은 곡인데 나라마다 번호가 달라, 이 판은 저장되지 않았고 다른 판(42)에만 평가가 있는 경우
    const mockUnsavedVersion = (myReview = null) => mockSongApi({
        '/api/songs/itunes/1001': { data: { ...SONG, id: null, ratingSongId: 42, likeCount: 0 } },
        '/api/songs/42/status': { data: { liked: true, listenLater: true, reviewed: Boolean(myReview), myReview, listenCount: 3 } },
    })

    it('저장되지 않은 판도 같은 곡의 평가 요약과 리뷰를 보이고, 좋아요는 이 판이 저장될 때까지 잠금', async () => {
        mockUnsavedVersion()
        renderSong({ route: '/songs/1001?tab=reviews' })

        expect(await screen.findByText('기타 리프가 좋습니다.')).toBeInTheDocument()
        const urls = api.get.mock.calls.map(([url]) => url)
        expect(urls).toContain('/api/songs/42/ratings')
        expect(urls.some((url) => url.startsWith('/api/reviews?songId=42&hasText=true&sort=latest'))).toBe(true)
        expect(screen.queryByText('아직 평가가 없습니다')).not.toBeInTheDocument()
        expect(screen.getByRole('button', { name: '리뷰를 남기면 좋아요를 쓸 수 있습니다' })).toHaveAttribute('aria-disabled', 'true')
        // 글과 리스트는 판마다 따로
        expect(urls.some((url) => url.includes('/api/songs/42/posts') || url.includes('/api/songs/42/lists'))).toBe(false)
    })

    it('저장되지 않은 판에서도 다른 판에 남긴 내 평가를 고치고, 다른 판의 좋아요·나중에 듣기는 가져오지 않음', async () => {
        const mine = { id: 9, rating: 4, headline: '', comment: '' }
        mockUnsavedVersion(mine)
        api.put.mockResolvedValue({ data: { ...mine, rating: 5 } })
        const { events } = renderSong({ user: { id: 1, username: 'me' } })

        expect(await screen.findByRole('button', { name: '내 평가 수정' })).toBeEnabled()
        expect(screen.getByRole('button', { name: '나중에 듣기' })).toBeInTheDocument()
        const summaries = () => api.get.mock.calls.filter(([url]) => url === '/api/songs/42/ratings').length
        const before = summaries()

        await events.click(within(screen.getByRole('radiogroup', { name: '바로 별점 남기기' })).getByRole('radio', { name: '5점' }))

        await waitFor(() => expect(api.put).toHaveBeenCalledWith('/api/reviews/9', expect.objectContaining({ rating: 5 })))
        expect(api.post).not.toHaveBeenCalled()
        await waitFor(() => expect(summaries()).toBeGreaterThan(before))
    })

    it('저장되지 않은 판을 평가해 곡이 저장되면 좋아요가 풀리고, 보던 평가 목록의 주소는 그대로', async () => {
        const saved = { id: 12, rating: 4, headline: '', comment: '' }
        let stored = false
        mockUnsavedVersion()
        const fallback = api.get.getMockImplementation()
        api.get.mockImplementation((url, config) => {
            if (stored && url === '/api/songs/itunes/1001') return Promise.resolve({ data: { ...SONG, id: 77, ratingSongId: 77, likeCount: 0 } })
            if (url === '/api/songs/77/status') return Promise.resolve({ data: { liked: false, listenLater: false, reviewed: true, myReview: saved, listenCount: 0 } })
            return fallback(url, config)
        })
        api.post.mockImplementation(() => {
            stored = true
            return Promise.resolve({ data: saved })
        })
        const { events } = renderSong({ user: { id: 1, username: 'me' } })
        const group = await screen.findByRole('radiogroup', { name: '바로 별점 남기기' })
        await waitFor(() => expect(within(group).getByRole('radio', { name: '4점' })).toBeEnabled())

        await events.click(within(group).getByRole('radio', { name: '4점' }))

        await waitFor(() => expect(screen.getByRole('button', { name: '좋아요 0' })).toBeEnabled())
        expect(screen.getByRole('button', { name: '내 평가 수정' })).toBeEnabled()
        expect(api.get.mock.calls.some(([url]) => url === '/api/songs/77/ratings' || url.startsWith('/api/reviews?songId=77'))).toBe(false)
    })

    it('비로그인은 곡을 조회하는 동안에도 로그인으로 이어지도록 잠그지 않음', async () => {
        renderFromSearch(pending, null)

        expect(await screen.findByRole('button', { name: '로그인하고 평가하기' })).toBeEnabled()
        expect(screen.getByRole('button', { name: '나중에 듣기' })).toBeEnabled()
    })

    it('비로그인은 상태를 조회하지 않고 잠그지도 않음', async () => {
        mockSongApi()
        renderSong()

        const ratingGroup = await screen.findByRole('radiogroup', { name: '바로 별점 남기기' })
        expect(within(ratingGroup).getByRole('radio', { name: '4점' })).toBeEnabled()
        await waitFor(() => expect(api.get).toHaveBeenCalledWith('/api/songs/42/ratings', expect.anything()))
        expect(api.get.mock.calls.some(([url]) => url.endsWith('/status'))).toBe(false)
    })
})

describe('SongDetailPage 머리 자리', () => {
    beforeEach(() => {
        api.get.mockReset()
    })

    it('앨범을 받기 전에는 미리듣기 단추가 비활성으로 자리를 잡고, 들을 곡이 있으면 켜짐', async () => {
        const album = deferred()
        mockSongApi({ '/api/albums/2001': album.promise })
        renderSong()

        await screen.findByRole('heading', { level: 1, name: 'Yellow' })
        expect(screen.getByRole('button', { name: 'Yellow 미리듣기' })).toBeDisabled()

        album.resolve({ data: { collectionId: 2001, title: 'Parachutes', tracks: [{ itunesTrackId: 1001, trackNumber: 5, title: 'Yellow', previewUrl: 'https://example.test/y.m4a' }] } })
        // 수록곡 줄에도 같은 이름의 단추가 있어 머리 안에서 찾음
        const head = within(screen.getByRole('region', { name: '곡 정보' }))
        await waitFor(() => expect(head.getByRole('button', { name: 'Yellow 미리듣기' })).toBeEnabled())
    })

    it('앨범에도 미리듣기가 없으면 단추를 뺌', async () => {
        mockSongApi()
        renderSong()

        await screen.findByRole('heading', { level: 1, name: 'Yellow' })
        await waitFor(() => expect(screen.queryByRole('button', { name: 'Yellow 미리듣기' })).toBeNull())
    })

    it('휴대폰에서 볼 짧은 이름이 둥근 단추마다 있고 단추 이름에 들어 있음', async () => {
        mockSongApi()
        renderSong()
        await screen.findByRole('heading', { level: 1, name: 'Yellow' })

        const captions = [['좋아요 5', '좋아요'], ['리스트에 담기', '리스트'], ['나중에 듣기', '나중에'], ['동작 더 보기', '더 보기']]
        captions.forEach(([name, caption]) => {
            expect(screen.getByRole('button', { name })).toHaveTextContent(caption)
            expect(name).toContain(caption)
        })
    })

    it('머리 별점은 반올림한 별 대신 보이는 평균과 같은 값 하나만 읽음', async () => {
        mockSongApi({ '/api/songs/42/ratings': { data: { reviewCount: 7, writtenReviewCount: 5, averageRating: 4.3, distribution: [] } } })
        renderSong()
        const head = within((await screen.findByRole('heading', { level: 1, name: 'Yellow' })).closest('.mb-cover-head'))

        expect(await head.findByText('5점 만점에 4.3점')).toBeInTheDocument()
        expect(head.queryByRole('img', { name: /5점 만점에/ })).toBeNull()
    })

    it('평점이 오기 전에도 평점 줄의 높이를 잡아 둠', async () => {
        const ratings = deferred()
        mockSongApi({ '/api/songs/42/ratings': ratings.promise })
        renderSong()

        const title = await screen.findByRole('heading', { level: 1, name: 'Yellow' })
        const row = title.parentElement.querySelector('.min-h-8')
        expect(row).toBeEmptyDOMElement()

        ratings.resolve({ data: { reviewCount: 1, averageRating: 4.5, distribution: [] } })
        await waitFor(() => expect(row).toHaveTextContent('평가 1개'))
    })
})

describe('SongDetailPage 수록곡', () => {
    beforeEach(() => {
        api.get.mockReset()
    })

    const albumTrack = (number) => ({
        itunesTrackId: 1000 + number, trackNumber: number, title: number === 1 ? 'Yellow' : `수록곡 ${number}`, previewUrl: `https://example.test/${number}.m4a`,
    })
    const mockAlbum = (count) => mockSongApi({
        '/api/albums/2001': { data: { collectionId: 2001, title: 'Parachutes', artist: 'Coldplay', tracks: Array.from({ length: count }, (_, index) => albumTrack(index + 1)) } },
        '/api/songs/itunes/1010': { data: { ...SONG, id: 43, itunesTrackId: 1010, title: '수록곡 10' } },
        '/api/songs/itunes/1002': { data: { ...SONG, id: 44, itunesTrackId: 1002, title: '수록곡 2' } },
    })

    it('열한 곡부터 여덟 줄로 접고, 접히는 줄의 곡으로 들어오면 펼쳐 두며, 곡을 옮길 때마다 다시 정함', async () => {
        mockAlbum(12)
        const { events, getLocation } = renderSong()
        await events.click(await screen.findByRole('button', { name: '12곡 모두 보기' }))
        const list = within(screen.getByRole('button', { name: '접기' }).closest('section'))
        await events.click(list.getByRole('link', { name: /수록곡 10/ }))

        expect(getLocation().pathname).toBe('/songs/1010')
        expect(await screen.findByRole('heading', { level: 1, name: '수록곡 10' })).toBeInTheDocument()
        expect(await screen.findByRole('button', { name: '접기' })).toHaveAttribute('aria-expanded', 'true')

        await events.click(within(screen.getByRole('button', { name: '접기' }).closest('section')).getByRole('link', { name: /수록곡 2/ }))
        expect(await screen.findByRole('heading', { level: 1, name: '수록곡 2' })).toBeInTheDocument()
        expect(await screen.findByRole('button', { name: '12곡 모두 보기' })).toHaveAttribute('aria-expanded', 'false')
    })

    it('한 곡짜리 앨범은 수록곡 목록을 두지 않고 정보가 전체 폭을 쓰며, 미리듣기 출처는 정보 아래에 남음', async () => {
        mockAlbum(1)
        renderSong()

        await screen.findByRole('heading', { level: 1, name: 'Yellow' })
        const head = within(screen.getByRole('region', { name: '곡 정보' }))
        await waitFor(() => expect(head.getByRole('button', { name: 'Yellow 미리듣기' })).toBeEnabled())
        expect(screen.queryByRole('heading', { name: 'Parachutes 수록곡' })).toBeNull()
        const info = screen.getByRole('region', { name: '정보' })
        expect(info.parentElement.className).not.toContain('lg:grid-cols')
        expect(within(info).getByText('미리듣기 제공: iTunes')).toBeInTheDocument()
        expect(within(info).getByText('1번')).toBeInTheDocument()
    })

    it('두 곡부터는 수록곡 목록을 보이고 출처는 그 아래 한 번만', async () => {
        mockAlbum(2)
        renderSong()

        const section = (await screen.findByRole('heading', { name: 'Parachutes 수록곡' })).closest('section')
        expect(within(section).getByText('미리듣기 제공: iTunes')).toBeInTheDocument()
        expect(screen.getAllByText('미리듣기 제공: iTunes')).toHaveLength(1)
    })
})

describe('SongDetailPage 오류·없음 상태', () => {
    beforeEach(() => {
        api.get.mockReset()
    })

    const failSong = (error) => {
        mockSongApi()
        const fallback = api.get.getMockImplementation()
        const state = { fail: true }
        api.get.mockImplementation((url, config) => {
            if (state.fail && (url === '/api/songs/itunes/1001' || url === '/api/songs/1001')) return Promise.reject(error)
            return fallback(url, config)
        })
        return state
    }

    it('곡을 불러오지 못하면 h1 제목을 alert로 알리고 다시 시도로 다시 조회', async () => {
        const state = failSong(Object.assign(new Error('Network Error'), { code: 'ERR_NETWORK' }))
        const { events } = renderSong()

        const heading = await screen.findByRole('heading', { level: 1, name: '곡 정보를 불러오지 못했습니다' })
        expect(heading.closest('[role="alert"]')).not.toBeNull()

        state.fail = false
        await events.click(screen.getByRole('button', { name: '다시 시도' }))
        expect(await screen.findByRole('heading', { level: 1, name: 'Yellow' })).toBeInTheDocument()
    })

    it('없는 곡은 h1 제목으로 안내하고 alert는 쓰지 않음', async () => {
        failSong(Object.assign(new Error('Not Found'), { response: { status: 404 } }))
        renderSong()

        const heading = await screen.findByRole('heading', { level: 1, name: '곡 정보를 찾을 수 없습니다' })
        expect(heading.closest('[role="alert"]')).toBeNull()
        expect(screen.getByRole('link', { name: '음악 찾기' })).toBeInTheDocument()
    })
})
