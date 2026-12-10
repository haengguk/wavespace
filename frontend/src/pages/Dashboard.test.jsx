import { act, screen, waitFor } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import api from '../api/axios'
import { setMediaMatches } from '../test/browserMocks'
import { renderWithProviders } from '../test/render'
import Dashboard from './Dashboard'

vi.mock('../api/axios', () => ({ default: { get: vi.fn(), post: vi.fn(), delete: vi.fn() } }))

const USER = { id: 7, username: 'listener', role: 'USER' }
const DIG_URL = '/api/dig/weekly/summary'
// 디깅 카드를 뺀 사이드 패널 4개
const SIDE_URLS = [
    '/api/songs/popular?size=6',
    '/api/lists?sort=popular&size=3',
    '/api/users/me/follow-suggestions?size=3',
    '/api/board?size=4&sort=createdAt,desc',
]

function mockApi() {
    api.get.mockImplementation((url) => {
        if (url === '/api/users/me') return Promise.resolve({ data: { id: 7, email: 'listener@example.test', emailVerified: true } })
        if (url === '/api/users/7') return Promise.resolve({ data: { id: 7, followingCount: 0 } })
        if (url === DIG_URL) return Promise.resolve({ data: { status: 'READY', weekStart: '2026-12-07', total: 15, remaining: 9 } })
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

    it('좁은 화면은 디깅 카드를 타임라인 위에 한 번만 두고, 사이드 패널은 화면에 가까워지기 전까지 요청하지 않음', async () => {
        const observers = stubObserver()
        renderWithProviders(<Dashboard />, { user: USER })

        const heading = await digHeading()
        expect(screen.getAllByRole('heading', { name: '이번 주 디깅' })).toHaveLength(1)
        expect(sidebar()).not.toContainElement(heading)
        const timeline = screen.getByRole('heading', { name: '타임라인' })
        expect(heading.compareDocumentPosition(timeline) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
        expect(requested()).toContain(DIG_URL)

        await screen.findByText('15곡 중 9곡이 남았습니다.')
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

    it('데스크톱(lg 이상)은 디깅 카드를 사이드바에 두고 모든 패널을 바로 요청', async () => {
        setMediaMatches('(min-width: 1024px)', true)
        const observers = stubObserver()
        renderWithProviders(<Dashboard />, { user: USER })

        const heading = await digHeading()
        expect(screen.getAllByRole('heading', { name: '이번 주 디깅' })).toHaveLength(1)
        expect(sidebar()).toContainElement(heading)
        await waitFor(() => expect(sideRequests().sort()).toEqual([...SIDE_URLS].sort()))
        expect(observers.some((item) => item.targets.some((target) => sidebar().contains(target)))).toBe(false)
    })

    it('IntersectionObserver가 없는 환경은 좁은 화면이어도 바로 요청', async () => {
        vi.stubGlobal('IntersectionObserver', undefined)
        renderWithProviders(<Dashboard />, { user: USER })

        await digHeading()
        await waitFor(() => expect(sideRequests().sort()).toEqual([...SIDE_URLS].sort()))
    })
})
