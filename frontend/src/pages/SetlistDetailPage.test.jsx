import { screen, within } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import api from '../api/axios'
import { renderWithProviders } from '../test/render'
import SetlistDetailPage from './SetlistDetailPage'

vi.mock('../api/axios', () => ({ default: { get: vi.fn() } }))

const SETLIST = {
    id: '34cc517',
    eventDate: '2025-12-16',
    artist: { name: 'Radiohead', itunesArtistId: 657515 },
    venueName: 'Royal Arena',
    cityName: 'Copenhagen',
    countryName: 'Denmark',
    tourName: 'European Tour 2025',
    info: null,
    url: 'https://www.setlist.fm/x',
    sets: [
        { name: null, encore: null, songs: [{ name: 'Intro', tape: true }, { name: 'Airbag', itunesTrackId: 1097861769, previewUrl: 'https://audio.example.test/airbag.m4a', averageRating: 4.6, reviewCount: 3 }, { name: 'Ful Stop', averageRating: 0, reviewCount: 0 }] },
        { name: null, encore: 1, songs: [{ name: 'Creep', coverArtistName: 'The Hollies' }] },
    ],
}

describe('SetlistDetailPage', () => {
    beforeEach(() => {
        api.get.mockReset()
        api.get.mockResolvedValue({ data: SETLIST })
    })

    it('찾은 곡은 상세·평점·미리듣기, 못 찾은 곡은 검색으로 이어지고 번호는 녹음을 빼고 이어 셈', async () => {
        renderWithProviders(<SetlistDetailPage />, { route: '/setlists/34cc517', path: '/setlists/:setlistId' })

        expect(await screen.findByRole('heading', { level: 1, name: 'Radiohead 세트리스트' })).toBeInTheDocument()
        const main = within(screen.getByRole('region', { name: '본 공연' })).getAllByRole('listitem')
        expect(within(main[0]).getByText('녹음')).toBeInTheDocument()
        expect(main[1]).toHaveTextContent('1Airbag')
        expect(within(main[1]).getByRole('link', { name: 'Airbag' })).toHaveAttribute('href', '/songs/1097861769')
        expect(within(main[1]).getByRole('button', { name: 'Airbag 미리듣기' })).toBeInTheDocument()
        expect(main[1]).toHaveTextContent('평균 평점 4.6')
        expect(main[2]).not.toHaveTextContent('평균 평점')
        expect(within(main[2]).getByRole('link', { name: 'Ful Stop, 곡 검색' })).toHaveAttribute('href', '/songs?q=Radiohead%20Ful%20Stop')
        expect(within(main[2]).queryByRole('button')).not.toBeInTheDocument()

        const encore = within(screen.getByRole('region', { name: '앙코르 1' })).getByRole('listitem')
        expect(encore).toHaveTextContent('3Creep')
        expect(encore).toHaveTextContent('원곡: The Hollies')
        // 미리듣기 주소는 누르기 전에는 묻지 않음
        expect(api.get).toHaveBeenCalledTimes(1)
    })

    it('투어 이름 앞에 무엇인지 보이고, 곡이 없으면 곡 수 줄 없이 안내만, 녹음만 있으면 녹음 수만', async () => {
        const options = { route: '/setlists/34cc517', path: '/setlists/:setlistId' }
        const full = renderWithProviders(<SetlistDetailPage />, options)
        expect((await screen.findByText('투어')).closest('li')).toHaveTextContent(/^투어 European Tour 2025$/)
        expect(screen.getByText(/녹음 재생/)).toHaveTextContent(/^곡 3개 · 녹음 재생 1개$/)
        full.unmount()

        api.get.mockResolvedValue({ data: { ...SETLIST, sets: [] } })
        const empty = renderWithProviders(<SetlistDetailPage />, options)
        expect(await screen.findByText('setlist.fm에 이 공연의 곡 목록이 아직 없습니다.')).toBeInTheDocument()
        expect(screen.queryByText(/0/, { selector: 'p, p *' })).toBeNull()
        empty.unmount()

        api.get.mockResolvedValue({ data: { ...SETLIST, sets: [{ name: null, encore: null, songs: [{ name: 'Intro', tape: true }] }] } })
        renderWithProviders(<SetlistDetailPage />, options)
        expect(await screen.findByText(/녹음 재생/)).toHaveTextContent(/^녹음 재생 1개$/)
    })

    it('뒤로 줄 없이 제목의 아티스트 이름이 그 아티스트의 공연 탭으로 이어짐', async () => {
        renderWithProviders(<SetlistDetailPage />, { route: '/setlists/34cc517', path: '/setlists/:setlistId' })

        const heading = await screen.findByRole('heading', { level: 1 })
        expect(within(heading).getByRole('link', { name: 'Radiohead' })).toHaveAttribute('href', '/artists/Radiohead?id=657515&tab=concerts')
        expect(screen.queryByRole('link', { name: /뒤로/ })).not.toBeInTheDocument()
        expect(screen.queryByRole('button', { name: /뒤로/ })).not.toBeInTheDocument()
        expect(screen.getByRole('link', { name: 'Radiohead setlist on setlist.fm' })).toHaveAttribute('rel', 'noopener')
    })
})
