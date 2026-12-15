import { screen, within } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import api from '../../../api/axios'
import { renderWithProviders } from '../../../test/render'
import ArtistsSummary from './ArtistsSummary'

vi.mock('../../../api/axios', () => ({ default: { get: vi.fn() } }))

const OPEN_KEY = 'wavespace_admin_artists_summary'

const coverage = (patch = {}) => ({
    generatedAt: '2026-12-16T12:00:00',
    artists: 40,
    waiting: 6,
    fanartEnabled: true,
    coverage: [
        { meta: 'PHOTO', found: 30, none: 6, pending: 4 },
        { meta: 'BANNER', found: 12, none: 28, pending: 0 },
        { meta: 'MBID', found: 25, none: 13, pending: 2 },
        { meta: 'FANART', found: 18, none: 20, pending: 2 },
        { meta: 'SIMILAR', found: 33, none: 7, pending: 0 },
        { meta: 'INFO', found: 35, none: 5, pending: 0 },
    ],
    shownPhoto: { manual: 3, fanart: 15, wikimedia: 14, none: 8 },
    ...patch,
})

describe('ArtistsSummary', () => {
    beforeEach(() => {
        api.get.mockReset()
        localStorage.setItem(OPEN_KEY, 'open')
    })
    afterEach(() => localStorage.removeItem(OPEN_KEY))

    it('메타마다 있음 비율과 확인 전 수, 보이는 사진 출처를 보인다', async () => {
        api.get.mockResolvedValue({ data: coverage() })
        renderWithProviders(<ArtistsSummary />)

        const photo = await screen.findByRole('meter', { name: '프로필 사진' })
        expect(photo).toHaveAttribute('aria-valuetext', '75%')
        expect(screen.getByRole('meter', { name: '배경 사진' })).toHaveAttribute('aria-valuetext', '30%')
        expect(screen.getByText('아티스트 40명')).toBeInTheDocument()
        expect(screen.getByText(/하나라도 확인 전인 아티스트 6명/)).toBeInTheDocument()
        expect(api.get).toHaveBeenCalledWith('/api/admin/artists/coverage', expect.anything())
        // 표: 있음·없음·확인 전
        const table = screen.getByRole('table', { name: /메타 보유율/ })
        const row = within(table).getByRole('row', { name: /MBID/ })
        expect(within(row).getAllByRole('cell').map((cell) => cell.textContent)).toEqual(['25', '13', '2'])
        // 출처 도넛 범례
        expect(screen.getAllByText('Fanart').length).toBeGreaterThan(0)
        expect(screen.getAllByText('사진 없음').length).toBeGreaterThan(0)
    })

    it('Fanart 키가 없으면 수집하지 않는다고 적고 출처에서 뺀다', async () => {
        api.get.mockResolvedValue({
            data: coverage({ fanartEnabled: false, shownPhoto: { manual: 3, fanart: 0, wikimedia: 29, none: 8 } }),
        })
        renderWithProviders(<ArtistsSummary />)

        expect(await screen.findByRole('meter', { name: 'Fanart' })).toHaveAttribute('aria-valuetext', '45%, 키가 없어 수집하지 않음')
        const donut = screen.getByRole('table', { name: /보이는 프로필 사진 출처/ })
        expect(within(donut).queryByText('Fanart')).not.toBeInTheDocument()
    })
})
