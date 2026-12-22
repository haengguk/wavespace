import { act, screen, waitFor, within } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import api from '../api/axios'
import { saveDigResume } from '../components/dig/digResume'
import { setMediaMatches } from '../test/browserMocks'
import { renderWithProviders } from '../test/render'
import Dashboard from './Dashboard'

vi.mock('../api/axios', () => ({ default: { get: vi.fn(), post: vi.fn(), delete: vi.fn() } }))

const USER = { id: 7, username: 'listener', role: 'USER' }
const DIG_URL = '/api/dig/weekly/summary'
const FEATURED_URL = '/api/songs/featured?size=6'
// 오른쪽 줄 목록 4개
const SIDE_URLS = [
    '/api/concerts?status=UPCOMING&foreignTour=true&page=0&size=3',
    '/api/lists?sort=popular&size=3',
    '/api/users/me/follow-suggestions?size=3',
    '/api/board?size=4&sort=createdAt,desc',
]

function mockApi() {
    api.get.mockImplementation((url) => {
        if (url === '/api/users/me') return Promise.resolve({ data: { id: 7, email: 'listener@example.test', emailVerified: true } })
        if (url === '/api/users/7') return Promise.resolve({ data: { id: 7, followingCount: 0 } })
        if (url === DIG_URL) return Promise.resolve({ data: { status: 'READY', weekStart: '2026-12-07', total: 15, remaining: 9, songs: [{ itunesTrackId: 1, title: 'Ditto', artist: 'NewJeans', imageUrl: null }] } })
        if (url === FEATURED_URL) return Promise.resolve({ data: { kind: 'POPULAR', songs: [{ itunesTrackId: 11, title: '인기 곡', artist: '가수', imageUrl: null, averageRating: 4.4, reviewCount: 8 }] } })
        if (url.startsWith('/api/music/previews')) return Promise.resolve({ data: [] })
        if (url.startsWith('/api/feed')) return Promise.resolve({ data: { items: [], nextCursor: null } })
        return Promise.resolve({ data: { content: [] } })
    })
}

const requested = () => api.get.mock.calls.map(([url]) => url)
const sideRequests = () => requested().filter((url) => SIDE_URLS.includes(url))

// 관찰 대상과 콜백을 모아 두고 테스트가 직접 교차 여부 전달
function stubObserver() {
    const observers = []
    vi.stubGlobal('IntersectionObserver', class {
        constructor(callback, options) {
            this.callback = callback
            this.options = options
            this.targets = []
            observers.push(this)
        }

        observe(target) { this.targets.push(target) }

        disconnect() { this.targets = [] }
    })
    return observers
}

const digHeading = () => screen.findByRole('heading', { name: '이번 주 디깅' })
const sidebar = () => screen.getByRole('complementary', { name: '둘러보기' })

describe('Dashboard 디깅 진입과 사이드 패널', () => {
    beforeEach(() => {
        api.get.mockReset()
        mockApi()
    })

    afterEach(() => {
        vi.unstubAllGlobals()
    })

    it('좁은 화면은 머리의 디깅을 낮은 카드로 두고, 오른쪽 목록은 화면에 가까워지기 전까지 요청하지 않음', async () => {
        const observers = stubObserver()
        renderWithProviders(<Dashboard />, { user: USER })

        const heading = await digHeading()
        expect(screen.getAllByRole('heading', { name: '이번 주 디깅' })).toHaveLength(1)
        expect(sidebar()).not.toContainElement(heading)
        const timeline = screen.getByRole('heading', { name: '타임라인' })
        expect(heading.compareDocumentPosition(timeline) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
        expect(requested()).toContain(DIG_URL)

        await screen.findByText('이번 주 디깅 · 9곡 남음')
        expect(screen.queryByText('15곡 중 9곡이 남았습니다.')).toBeNull()
        expect(sideRequests()).toEqual([])

        const observer = observers.find((item) => item.targets.some((target) => sidebar().contains(target)))
        expect(observer).toBeDefined()
        act(() => observer.callback([{ isIntersecting: false }]))
        expect(sideRequests()).toEqual([])

        act(() => observer.callback([{ isIntersecting: true }]))
        await waitFor(() => expect(sideRequests().sort()).toEqual([...SIDE_URLS].sort()))
        // 한 번 그린 뒤에는 관찰을 풀어 다시 멀어져도 패널 유지
        expect(observer.targets).toEqual([])
        expect(await screen.findAllByRole('heading', { name: '이번 주 디깅' })).toHaveLength(1)
    })

    it('데스크톱(lg 이상)은 디깅을 머리의 옆 칸에 펼치고 오른쪽 목록을 바로 요청', async () => {
        setMediaMatches('(min-width: 1024px)', true)
        const observers = stubObserver()
        renderWithProviders(<Dashboard />, { user: USER })

        await digHeading()
        expect(screen.getAllByRole('heading', { name: '이번 주 디깅' })).toHaveLength(1)
        expect(screen.getByText('15곡 중 9곡이 남았습니다.')).toBeInTheDocument()
        await waitFor(() => expect(sideRequests().sort()).toEqual([...SIDE_URLS].sort()))
        expect(observers.some((item) => item.targets.some((target) => sidebar().contains(target)))).toBe(false)
    })

    it('오른쪽 칸의 높이가 바뀔 때마다 다시 재어 멈추는 자리에 반영', async () => {
        const observed = []
        vi.stubGlobal('ResizeObserver', class {
            constructor(callback) { this.callback = callback }

            observe(target) { observed.push({ target, notify: this.callback }) }

            disconnect() {}
        })
        renderWithProviders(<Dashboard />, { user: USER })
        await digHeading()

        const aside = sidebar()
        const { notify } = observed.find(({ target }) => target === aside)
        for (const height of [320, 861]) {
            Object.defineProperty(aside, 'offsetHeight', { value: height, configurable: true })
            notify([])
            expect(aside.style.getPropertyValue('--home-aside-h')).toBe(`${height}px`)
        }
    })

    it('인기 곡 선반은 타임라인 위에 오고 모두 보기는 많이 평가된 곡 순위로 감', async () => {
        renderWithProviders(<Dashboard />, { user: USER })

        const song = await screen.findByRole('link', { name: '인기 곡' })
        expect(song).toHaveAttribute('href', '/songs/11')
        expect(song.compareDocumentPosition(screen.getByRole('heading', { name: '타임라인' })) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
        expect(screen.getByRole('link', { name: '인기 곡 모두 보기' })).toHaveAttribute('href', '/rankings?type=SONG&sort=popular')
        expect(requested().filter((url) => url === FEATURED_URL)).toHaveLength(1)
    })

    it('햄버거 메뉴를 쓰는 폭에서는 인기 곡 위에 인기 리뷰·커뮤니티·리스트 바로가기를 둠', async () => {
        renderWithProviders(<Dashboard />, { user: USER })

        const nav = screen.getByRole('navigation', { name: '홈 바로가기' })
        expect(nav).toHaveClass('lg:hidden')
        // 리뷰 화면의 기본은 최신순
        expect(within(nav).getAllByRole('link').map((link) => [link.textContent, link.getAttribute('href')]))
            .toEqual([['인기 리뷰', '/reviews?order=popular'], ['커뮤니티', '/community'], ['리스트', '/lists']])
        expect(nav.compareDocumentPosition(await screen.findByRole('heading', { name: '인기 곡' }))).toBe(Node.DOCUMENT_POSITION_FOLLOWING)
    })

    it('인기 곡 → 별점 칸 → 새로 나온 앨범 → 타임라인 순서이고, 별점 칸은 위 선반에 있는 곡을 빼고 권함', async () => {
        const base = api.get.getMockImplementation()
        const pick = (id, title) => ({ itunesTrackId: id, title, artist: '가수', genre: 'K-Pop', imageUrl: null })
        api.get.mockImplementation((url) => {
            if (url === '/api/users/me') return Promise.resolve({ data: { id: 7, email: 'listener@example.test', emailVerified: true, preferredGenres: ['KPOP', 'ROCK'] } })
            if (url.startsWith('/api/songs/popular?genres=KPOP,ROCK')) return Promise.resolve({ data: { content: [pick(11, '인기 곡'), pick(12, '권하는 곡')] } })
            if (url.startsWith('/api/albums/new-releases')) return Promise.resolve({ data: { items: [{ itunesCollectionId: 31, title: '새 앨범 - EP', artist: '가수', releaseDate: '2026-12-10', recordType: 'EP', chartRank: 2 }] } })
            return base(url)
        })
        renderWithProviders(<Dashboard />, { user: USER })

        const rate = await screen.findByRole('radiogroup', { name: '권하는 곡 별점' })
        const album = await screen.findByRole('link', { name: '새 앨범' })
        expect(album).toHaveAttribute('href', '/albums/31')
        const order = [await screen.findByRole('link', { name: '인기 곡' }), rate, album, screen.getByRole('heading', { name: '타임라인' })]
        order.slice(1).forEach((node, index) => {
            expect(order[index].compareDocumentPosition(node) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
        })
        expect(screen.getByRole('link', { name: '새로 나온 앨범 모두 보기' })).toHaveAttribute('href', '/new-releases')
    })

    it('이메일 안내는 내 정보를 기다리지 않고 세션 값으로 처음부터 자리를 잡고, 받은 값이 다르면 그 값을 따름', async () => {
        const base = api.get.getMockImplementation()
        let resolveMe
        api.get.mockImplementation((url) => (url === '/api/users/me' ? new Promise((resolve) => { resolveMe = resolve }) : base(url)))
        renderWithProviders(<Dashboard />, { user: { ...USER, email: null, emailVerified: false } })

        expect(screen.getByRole('link', { name: '이메일 등록' })).toBeInTheDocument()

        // 설정에서 방금 등록해 세션 값이 낡은 경우
        await act(async () => resolveMe({ data: { id: 7, email: 'listener@example.test', emailVerified: false } }))
        expect(screen.getByRole('button', { name: '다시 보내기' })).toBeInTheDocument()
        expect(screen.queryByRole('link', { name: '이메일 등록' })).toBeNull()
    })

    it('세션이나 받은 값 중 하나라도 인증을 마쳤으면 이메일 안내를 띄우지 않음', async () => {
        const close = () => screen.queryByRole('button', { name: /^안내 닫기/ })
        const verifiedSession = renderWithProviders(<Dashboard />, { user: { ...USER, email: 'listener@example.test', emailVerified: true } })
        expect(close()).toBeNull()
        await digHeading()
        expect(close()).toBeNull()
        verifiedSession.unmount()

        // 다른 기기에서 인증을 마쳐 세션만 낡은 경우
        renderWithProviders(<Dashboard />, { user: { ...USER, email: 'listener@example.test', emailVerified: false } })
        expect(close()).toBeInTheDocument()
        await waitFor(() => expect(close()).toBeNull())
    })

    it('IntersectionObserver가 없는 환경은 좁은 화면이어도 바로 요청', async () => {
        vi.stubGlobal('IntersectionObserver', undefined)
        renderWithProviders(<Dashboard />, { user: USER })

        await digHeading()
        await waitFor(() => expect(sideRequests().sort()).toEqual([...SIDE_URLS].sort()))
    })

    it('이번 주 묶음이 아직 없으면 이번 주 탭을 열지 않아도 한 번 준비해 다음 곡을 보여 줌', async () => {
        sessionStorage.clear()
        mockApi()
        const base = api.get.getMockImplementation()
        api.get.mockImplementation((url) => (url === DIG_URL ? Promise.resolve({ data: { status: 'NONE' } }) : base(url)))
        api.post.mockReset()
        api.post.mockResolvedValue({ data: { status: 'READY', weekStart: '2026-12-07', total: 15, remaining: 15, songs: [{ itunesTrackId: 2, title: 'And July', artist: 'Heize', imageUrl: null }] } })
        stubObserver()
        renderWithProviders(<Dashboard />, { user: USER })

        expect(await screen.findByText('이번 주 디깅 · 15곡 남음')).toBeInTheDocument()
        expect(api.post).toHaveBeenCalledTimes(1)
        expect(api.post).toHaveBeenCalledWith('/api/dig/weekly/prepare')
    })

    describe('이번 주 디깅을 다 들은 뒤', () => {
        const SESSION_URL = '/api/dig/session'
        const song = (id) => ({ itunesTrackId: id, title: `곡 ${id}`, artist: '가수', imageUrl: `https://example.test/${id}/100x100bb.jpg` })
        const TASTE = { status: 'READY', cards: [21, 22, 23, 24].map((id) => ({ song: song(id), previewUrl: `https://example.test/${id}.m4a`, source: 'CHART' })) }
        const frontCover = (container) => container.querySelector('#home-dig').closest('section').querySelector('img:last-of-type')?.getAttribute('src')
        const sessionCalls = () => requested().filter((url) => url === SESSION_URL)

        const mockDone = (session) => {
            const base = api.get.getMockImplementation()
            api.get.mockImplementation((url) => {
                if (url === DIG_URL) return Promise.resolve({ data: { status: 'DONE', weekStart: '2026-12-07', total: 15, remaining: 0, saved: 5, rated: 0, songs: [song(1)] } })
                if (url === SESSION_URL) return session instanceof Error ? Promise.reject(session) : Promise.resolve({ data: session })
                return base(url)
            })
        }

        beforeEach(() => {
            localStorage.clear()
            sessionStorage.clear()
            stubObserver()
        })

        it('내 취향 디깅을 한 번 골라 커버로 쓰고, 다시 열면 같은 판을 그대로 씀', async () => {
            mockDone(TASTE)
            const first = renderWithProviders(<Dashboard />, { user: USER })
            await waitFor(() => expect(frontCover(first.container)).toBe('https://example.test/21/200x200bb.jpg'))
            first.unmount()
            // 새 탭은 sessionStorage가 비어 있음
            sessionStorage.clear()

            const second = renderWithProviders(<Dashboard />, { user: USER })
            await waitFor(() => expect(frontCover(second.container)).toBe('https://example.test/21/200x200bb.jpg'))
            expect(sessionCalls()).toHaveLength(1)
        })

        it('하던 디깅이 있으면 새로 고르지 않고 그 판의 남은 곡을 커버로 씀', async () => {
            mockDone(TASTE)
            saveDigResume(USER.id, { seed: 'artist:9', genre: '', familiarity: '', session: { cards: TASTE.cards }, index: 2, judgments: [] })

            const { container } = renderWithProviders(<Dashboard />, { user: USER })

            expect(await screen.findByText('2곡이 남았습니다.')).toBeInTheDocument()
            expect(frontCover(container)).toBe('https://example.test/23/200x200bb.jpg')
            expect(sessionCalls()).toHaveLength(0)
        })

        it.each([
            ['고를 곡이 없으면', { status: 'EMPTY', cards: [] }],
            ['고르지 못하면', new Error('실패')],
        ])('%s 커버 없이 두고 다음에 열 때 다시 고름', async (_, session) => {
            mockDone(session)
            const first = renderWithProviders(<Dashboard />, { user: USER })
            await waitFor(() => expect(first.container.querySelector('#home-dig ~ a svg.lucide-disc-3')).not.toBeNull())
            expect(frontCover(first.container)).toBeUndefined()
            first.unmount()

            renderWithProviders(<Dashboard />, { user: USER })
            await waitFor(() => expect(sessionCalls()).toHaveLength(2))
        })
    })

    it('들을 곡이 남아 있으면 내 취향 디깅을 미리 고르지 않음', async () => {
        stubObserver()
        renderWithProviders(<Dashboard />, { user: USER })
        await screen.findByText('이번 주 디깅 · 9곡 남음')
        expect(requested()).not.toContain('/api/dig/session')
    })

    it('후보가 모자라 준비해도 NONE이면 이 탭에서는 다시 준비하지 않음', async () => {
        sessionStorage.clear()
        mockApi()
        const base = api.get.getMockImplementation()
        api.get.mockImplementation((url) => (url === DIG_URL ? Promise.resolve({ data: { status: 'NONE' } }) : base(url)))
        api.post.mockReset()
        api.post.mockResolvedValue({ data: { status: 'NONE' } })
        stubObserver()
        const first = renderWithProviders(<Dashboard />, { user: USER })
        await waitFor(() => expect(api.post).toHaveBeenCalledTimes(1))
        await screen.findByRole('link', { name: /디깅 시작/ })
        first.unmount()

        renderWithProviders(<Dashboard />, { user: USER })
        await screen.findByRole('link', { name: /디깅 시작/ })
        expect(api.post).toHaveBeenCalledTimes(1)
    })
})
