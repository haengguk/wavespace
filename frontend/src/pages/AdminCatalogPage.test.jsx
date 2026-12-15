import { screen, within } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import api from '../api/axios'
import { renderWithProviders } from '../test/render'
import AdminCatalogPage from './AdminCatalogPage'

vi.mock('../api/axios', () => ({ default: { get: vi.fn(), post: vi.fn() } }))

const ADMIN = { id: 1, username: 'admin', role: 'ADMIN' }
const NOW = new Date('2026-12-16T14:20:00')
const DATES = ['2026-12-10', '2026-12-11', '2026-12-12', '2026-12-13', '2026-12-14', '2026-12-15', '2026-12-16']

const catalog = (patch = {}) => ({
    generatedAt: '2026-12-16T14:20:00',
    range: { days: 7, from: '2026-12-10', to: '2026-12-16', previousFrom: '2026-12-03' },
    unit: 'DAY',
    songs: { active: 3, unavailable: 1, removed: 1 },
    albums: { active: 1, unavailable: 1, removed: 1 },
    albumsAdded: { value: 1, previous: 1 },
    albumAdditions: DATES.map((date, index) => ({ date, value: index === 1 ? 1 : 0 })),
    chartFetches: [
        { country: 'KR', chartType: 'SONGS', fetchedAt: '2026-12-16T04:00:00' },
        { country: 'US', chartType: 'SONGS', fetchedAt: '2026-12-15T04:00:00' },
        { country: 'JP', chartType: 'ALBUMS', fetchedAt: '2026-12-13T04:00:00' },
    ],
    concerts: { active: 3, detailed: 2, linked: 1, suggestedOnly: 1 },
    ...patch,
})

describe('AdminCatalogPage', () => {
    beforeEach(() => {
        api.get.mockReset()
        vi.useFakeTimers({ toFake: ['Date'] })
        vi.setSystemTime(NOW)
    })
    afterEach(() => vi.useRealTimers())

    it('곡·앨범 상태와 앨범 추가를 보인다', async () => {
        api.get.mockResolvedValue({ data: catalog() })
        renderWithProviders(<AdminCatalogPage />, { route: '/admin/catalog', user: ADMIN })

        const music = await screen.findByRole('region', { name: '곡·앨범' })
        expect(api.get.mock.calls[0][0]).toBe('/api/admin/stats/catalog?range=30')
        expect(within(music).getByRole('table', { name: /곡 상태/ })).toHaveTextContent('제공 중단')
        expect(within(music).getByText('5개')).toBeInTheDocument()
        expect(within(music).getByText(/이전 7일과 같습니다/)).toBeInTheDocument()
    })

    it('차트 수집은 하루를 넘기면 경고, 이틀을 넘기면 멈춤으로 적고 공연 연결 단계를 보인다', async () => {
        api.get.mockResolvedValue({ data: catalog() })
        renderWithProviders(<AdminCatalogPage />, { route: '/admin/catalog', user: ADMIN })

        const sync = await screen.findByRole('region', { name: '수집·연결' })
        expect(within(sync).getByRole('meter', { name: '한국 곡 차트' })).toHaveAttribute('aria-valuetext', '10시간 전')
        expect(within(sync).getByRole('meter', { name: '미국 곡 차트' })).toHaveAttribute('aria-valuetext', '1일 전, 하루 넘게 안 받음')
        expect(within(sync).getByRole('meter', { name: '일본 앨범 차트' })).toHaveAttribute('aria-valuetext', '3일 전, 이틀 넘게 멈춤')
        expect(within(sync).getByRole('table', { name: /공연 연결 단계별 공연/ })).toHaveTextContent('아티스트 확정')
        expect(within(sync).getByText('확신 못 한 후보만 있는 공연 1개는 화면에 보이지 않습니다')).toBeInTheDocument()
    })
})
