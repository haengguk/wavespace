import { screen, within } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import api from '../api/axios'
import { renderWithProviders } from '../test/render'
import AdminContentPage from './AdminContentPage'

vi.mock('../api/axios', () => ({ default: { get: vi.fn(), post: vi.fn() } }))

const ADMIN = { id: 1, username: 'admin', role: 'ADMIN' }
const DATES = ['2026-12-10', '2026-12-11', '2026-12-12', '2026-12-13', '2026-12-14', '2026-12-15', '2026-12-16']

const content = (patch = {}) => ({
    generatedAt: '2026-12-16T14:20:00',
    range: { days: 7, from: '2026-12-10', to: '2026-12-16', previousFrom: '2026-12-03' },
    unit: 'DAY',
    textReviews: { count: 1, of: 2, ratio: null },
    rating: { average: 3.5, previous: 5.0, rated: 2, overall: 4.0 },
    reviewLikes: { value: 1, previous: 1 },
    publicLists: { count: 12, of: 20, ratio: 0.6 },
    hidden: { hidden: 1, created: 5 },
    ratingTrend: DATES.map((date, index) => ({ date, average: index === 1 ? 4.0 : index === 2 ? 3.0 : null, rated: index === 1 || index === 2 ? 1 : 0 })),
    likes: DATES.map((date, index) => ({ date, value: index === 3 ? 1 : 0 })),
    reviewFlow: { start: 3, created: 3, deleted: 2, hidden: 1, end: 3 },
    ...patch,
})

const cardText = (label) => screen.getByText(label).parentElement.textContent

describe('AdminContentPage', () => {
    beforeEach(() => api.get.mockReset())

    it('글 비율·평균 별점·좋아요·공개 리스트와 숨김 비율을 보인다', async () => {
        api.get.mockResolvedValue({ data: content() })
        renderWithProviders(<AdminContentPage />, { route: '/admin/content', user: ADMIN })

        expect(await screen.findByText('글을 쓴 리뷰')).toBeInTheDocument()
        expect(api.get.mock.calls[0][0]).toBe('/api/admin/stats/content?range=30')
        // 리뷰 10개 전에는 비율 대신 n/N
        expect(cardText('글을 쓴 리뷰')).toContain('/2')
        expect(cardText('공개 리스트')).toContain('%')
        expect(screen.getByText(/이전 7일 5\.0점보다 1\.5점 줄어듦/)).toBeInTheDocument()
        expect(screen.getByRole('meter', { name: '새로 쓴 것 대비 관리자가 숨긴 것' })).toHaveAttribute('aria-valuetext', '1/5 · 1개')
    })

    it('리뷰 변화는 작성자가 지운 것과 관리자가 숨긴 것을 나눠 보인다', async () => {
        api.get.mockResolvedValue({ data: content() })
        renderWithProviders(<AdminContentPage />, { route: '/admin/content?range=7', user: ADMIN })

        const reviews = await screen.findByRole('region', { name: '리뷰' })
        expect(api.get.mock.calls[0][0]).toBe('/api/admin/stats/content?range=7')
        const flow = within(reviews).getByRole('table', { name: /리뷰 수 변화/ })
        expect(within(flow).getByRole('row', { name: /작성자가 지움/ })).toHaveTextContent('−2개')
        expect(within(flow).getByRole('row', { name: /관리자가 숨김/ })).toHaveTextContent('−1개')
        expect(within(reviews).getByText('이 기간 3.5점')).toBeInTheDocument()
        expect(within(reviews).getByRole('table', { name: /평균 별점 추이/ })).toBeInTheDocument()
    })

    it('리뷰가 없으면 별점 칸은 비우고 선 대신 문구', async () => {
        api.get.mockResolvedValue({
            data: content({
                textReviews: { count: 0, of: 0, ratio: null },
                rating: { average: null, previous: null, rated: 0, overall: null },
                ratingTrend: DATES.map((date) => ({ date, average: null, rated: 0 })),
                hidden: { hidden: 0, created: 0 },
            }),
        })
        renderWithProviders(<AdminContentPage />, { route: '/admin/content', user: ADMIN })

        expect(await screen.findByText('이 기간에 리뷰가 없습니다')).toBeInTheDocument()
        expect(cardText('평균 별점')).toContain('—')
        expect(screen.getByText('이 기간에 새로 쓴 것이 없습니다')).toBeInTheDocument()
    })
})
