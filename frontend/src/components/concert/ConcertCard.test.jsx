import { screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { renderWithProviders } from '../../test/render'
import ConcertCard from './ConcertCard'

const CONCERT = {
    kopisId: 'PF1', title: 'GLOBAL CALLING: MAX STYLER', startDate: '2099-01-27', endDate: '2099-01-27',
    area: '서울특별시', venueName: '올림픽홀', foreignTour: true, festival: false, artists: [],
}
const renderCard = (concert) => renderWithProviders(<ConcertCard concert={{ ...CONCERT, ...concert }} />)

describe('ConcertCard', () => {
    it('내한은 제목이 아니라 날짜 뒤에 붙음', () => {
        renderCard({ festival: true })

        expect(screen.getByRole('heading', { level: 3 })).toHaveTextContent(/^GLOBAL CALLING: MAX STYLER$/)
        expect(screen.getByText(/^2099\.1\.27/)).toHaveTextContent(/· 내한 · 페스티벌$/)
    })

    it('장소는 짧은 지역 이름과 공연장 이름을 모두 보이고, 없는 값은 건너뜀', () => {
        const { unmount } = renderCard({ area: '전남광주통합특별시', venueName: '광주예술의전당 대극장' })
        expect(screen.getByText('광주·전남').parentElement).toHaveTextContent(/^광주·전남 광주예술의전당 대극장$/)
        unmount()

        const areaOnly = renderCard({ venueName: null })
        expect(screen.getByText('서울').parentElement).toHaveTextContent(/^서울$/)
        areaOnly.unmount()

        renderCard({ area: null })
        expect(screen.getByText('올림픽홀').parentElement).toHaveTextContent(/^올림픽홀$/)
    })

    it('연결된 아티스트 앞에 출연 라벨을 붙이고, 아티스트가 없거나 숨긴 곳에서는 라벨도 없음', () => {
        const artists = [{ name: '잔나비', itunesArtistId: 4 }, { name: '실리카겔', itunesArtistId: 5 }]
        const { unmount } = renderCard({ artists })
        expect(screen.getByText('출연').parentElement).toHaveTextContent(/^출연 잔나비, 실리카겔$/)
        expect(screen.getByRole('link', { name: '실리카겔' })).toHaveAttribute('href', expect.stringContaining('id=5'))
        unmount()

        const without = renderCard()
        expect(screen.queryByText('출연')).toBeNull()
        without.unmount()

        renderWithProviders(<ConcertCard concert={{ ...CONCERT, artists }} showArtists={false} />)
        expect(screen.queryByText('출연')).toBeNull()
    })

    it('제목에 이미 내한이 있으면 되풀이하지 않음', () => {
        renderCard({ title: '마룬5 내한공연' })

        expect(screen.getByText(/^2099\.1\.27/)).not.toHaveTextContent('내한')
    })
})
