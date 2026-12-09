import { screen } from '@testing-library/react'
import { Route, Routes } from 'react-router-dom'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import api from '../api/axios'
import { renderWithProviders } from '../test/render'
import ConcertDetailPage from './ConcertDetailPage'

vi.mock('../api/axios', () => ({ default: { get: vi.fn() } }))

describe('ConcertDetailPage', () => {
    beforeEach(() => {
        api.get.mockReset()
    })

    it('모바일과 데스크톱에서 중복 없이 단일 h1 제목만 렌더링', async () => {
        api.get.mockResolvedValueOnce({
            data: {
                kopisId: 'PF123456',
                title: '검정치마 단독 공연',
                status: 'UPCOMING',
                startDate: '2026-12-20',
                endDate: '2026-12-21',
                openRun: false,
                foreignTour: false,
                festival: false,
                area: 'SEOUL',
                venueName: '올림픽홀',
                venue: { name: '올림픽홀', address: '서울 송파구' },
                posterUrl: 'https://example.test/poster.jpg',
                artists: [],
                ticketLinks: [],
                detailFetchedAt: '2026-12-09T00:00:00Z',
            },
        })

        renderWithProviders(
            <Routes>
                <Route path="/concerts/:kopisId" element={<ConcertDetailPage />} />
            </Routes>,
            { route: '/concerts/PF123456' },
        )

        const headings = await screen.findAllByRole('heading', { level: 1 })
        expect(headings).toHaveLength(1)
        expect(headings[0]).toHaveTextContent('검정치마 단독 공연')
    })
})
