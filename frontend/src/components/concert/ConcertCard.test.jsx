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

    it('제목에 이미 내한이 있으면 되풀이하지 않음', () => {
        renderCard({ title: '마룬5 내한공연' })

        expect(screen.getByText(/^2099\.1\.27/)).not.toHaveTextContent('내한')
    })
})
