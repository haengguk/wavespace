import { screen, waitFor } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import api from '../../api/axios'
import { renderWithProviders } from '../../test/render'
import GenreBrowser from './GenreBrowser'

vi.mock('../../api/axios', () => ({ default: { get: vi.fn() } }))

const GENRES = [{ code: 'KPOP', label: 'K-Pop' }, { code: 'POP', label: '팝' }]
const songUrls = () => api.get.mock.calls.map(([url]) => url).filter((url) => url.startsWith('/api/songs/search'))

describe('GenreBrowser', () => {
    beforeEach(() => {
        api.get.mockReset()
        api.get.mockImplementation((url) => Promise.resolve({ data: url === '/api/genres/preferred' ? GENRES : { content: [] } }))
    })

    it('고르지 않았거나 모르는 값이면 첫 장르의 곡을 보임', async () => {
        renderWithProviders(<GenreBrowser selected="Alternative" onSelect={() => {}} />)

        expect(await screen.findByRole('button', { name: 'K-Pop' })).toHaveAttribute('aria-pressed', 'true')
        expect(await screen.findByRole('heading', { name: 'K-Pop' })).toBeInTheDocument()
        await waitFor(() => expect(songUrls()).toEqual(['/api/songs/search?genreCode=KPOP&size=24']))
    })

    it('고른 장르의 곡을 찾고, 다른 장르를 누르면 코드로 알림', async () => {
        const onSelect = vi.fn()
        const { events } = renderWithProviders(<GenreBrowser selected="POP" onSelect={onSelect} />)

        expect(await screen.findByRole('button', { name: '팝' })).toHaveAttribute('aria-pressed', 'true')
        await waitFor(() => expect(songUrls()).toEqual(['/api/songs/search?genreCode=POP&size=24']))
        await events.click(screen.getByRole('button', { name: 'K-Pop' }))
        expect(onSelect).toHaveBeenCalledWith('KPOP')
    })
})
