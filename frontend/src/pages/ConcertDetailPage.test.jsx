import { screen, within } from '@testing-library/react'
import { Route, Routes } from 'react-router-dom'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import api from '../api/axios'
import { renderWithProviders } from '../test/render'
import ConcertDetailPage from './ConcertDetailPage'

vi.mock('../api/axios', () => ({ default: { get: vi.fn() } }))

const CONCERT = {
    kopisId: 'PF123456',
    title: '검정치마 단독 공연',
    status: 'UPCOMING',
    startDate: '2026-12-20',
    endDate: '2026-12-21',
    openRun: false,
    foreignTour: false,
    festival: false,
    area: '서울특별시',
    venueName: '올림픽홀',
    venue: { name: '올림픽홀', address: '서울 송파구' },
    posterUrl: 'https://example.test/poster.jpg',
    artists: [{ itunesArtistId: 42, name: '검정치마' }],
    ticketLinks: [{ name: '멜론티켓', url: 'https://ticket.melon.com/x' }, { name: '예스24', url: 'https://ticket.yes24.com/y' }],
    scheduleText: '일요일(18:00)',
    detailFetchedAt: '2026-12-09T00:00:00Z',
}
const SETLIST = { id: '34cc517', eventDate: '2026-10-07', venueName: 'Olympic Hall', cityName: 'Seoul', countryCode: 'KR', tourName: null, songCount: 20, url: 'https://www.setlist.fm/x' }

const serve = (concert) => api.get.mockImplementation((url) => Promise.resolve({
    data: url.endsWith('/setlists')
        ? { enabled: true, setlists: [{ artist: { name: '검정치마' }, artistUrl: 'https://www.setlist.fm/setlists/x.html', setlist: SETLIST }] }
        : concert,
}))

const renderPage = () => renderWithProviders(
    <Routes>
        <Route path="/concerts/:kopisId" element={<ConcertDetailPage />} />
    </Routes>,
    { route: '/concerts/PF123456' },
)

const follows = (first, second) => Boolean(first.compareDocumentPosition(second) & Node.DOCUMENT_POSITION_FOLLOWING)

describe('ConcertDetailPage', () => {
    beforeEach(() => {
        api.get.mockReset()
    })

    it('모바일과 데스크톱에서 중복 없이 단일 h1 제목만 렌더링', async () => {
        serve(CONCERT)
        renderPage()

        const headings = await screen.findAllByRole('heading', { level: 1 })
        expect(headings).toHaveLength(1)
        expect(headings[0]).toHaveTextContent('검정치마 단독 공연')
        expect(screen.getByRole('link', { name: '검정치마' })).toHaveAttribute('href', `/artists/${encodeURIComponent('검정치마')}?id=42`)
    })

    it('예정 공연은 예매처를 공연 정보보다 먼저 두고 예매처마다 새 창으로 이어짐', async () => {
        serve(CONCERT)
        renderPage()

        const tickets = await screen.findByRole('region', { name: '예매처' })
        const links = within(tickets).getAllByRole('link')
        expect(links.map((link) => link.getAttribute('href'))).toEqual(['https://ticket.melon.com/x', 'https://ticket.yes24.com/y'])
        expect(links[0]).toHaveAccessibleName(/멜론티켓.*예매.*새 창/)
        expect(follows(tickets, screen.getByRole('region', { name: '공연 정보' }))).toBe(true)
        expect(screen.queryByRole('region', { name: '이 공연의 세트리스트' })).not.toBeInTheDocument()
    })

    it('끝난 공연은 예매처를 숨기고 세트리스트를 공연 정보보다 먼저 보임', async () => {
        serve({ ...CONCERT, status: 'PAST', startDate: '2026-10-07', endDate: '2026-10-07' })
        renderPage()

        const setlists = await screen.findByRole('region', { name: '이 공연의 세트리스트' })
        expect(await within(setlists).findByRole('link', { name: /^검정치마\s*·\s*2026\.10\.7/ })).toHaveAttribute('href', '/setlists/34cc517')
        expect(within(setlists).getByRole('link', { name: '검정치마 setlists on setlist.fm' })).toHaveAttribute('href', 'https://www.setlist.fm/setlists/x.html')
        expect(follows(setlists, screen.getByRole('region', { name: '공연 정보' }))).toBe(true)
        expect(screen.queryByRole('region', { name: '예매처' })).not.toBeInTheDocument()
    })

    it('상세를 아직 못 받은 공연은 안내 문구 없이 있는 정보만 보이고, 제목에 있는 내한 표시는 되풀이하지 않음', async () => {
        serve({ ...CONCERT, title: '마룬5 내한공연', foreignTour: true, festival: true, genreName: '대중음악', scheduleText: null, ticketLinks: [], detailFetchedAt: null })
        renderPage()

        const info = await screen.findByRole('region', { name: '공연 정보' })
        expect(within(info).getAllByRole('term').map((term) => term.textContent)).toEqual(['장르'])
        expect(screen.queryByText(/불러오지 못했습니다/)).not.toBeInTheDocument()
        expect(screen.queryByText('내한')).not.toBeInTheDocument()
        expect(screen.getByText('페스티벌')).toBeInTheDocument()
    })

    it('보일 정보가 하나도 없으면 공연 정보 구역을 그리지 않음', async () => {
        serve({ ...CONCERT, scheduleText: null, genreName: null, detailFetchedAt: null })
        renderPage()

        expect(await screen.findByRole('heading', { level: 1 })).toBeInTheDocument()
        expect(screen.queryByRole('region', { name: '공연 정보' })).not.toBeInTheDocument()
    })
})
