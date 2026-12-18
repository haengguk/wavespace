import { screen } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { useSearchResults } from '../../hooks/useSearchResults'
import { setReducedMotion } from '../../test/browserMocks'
import { renderWithProviders } from '../../test/render'
import ListMusicPicker from './ListMusicPicker'

vi.mock('../../hooks/useSearchResults', () => ({ useSearchResults: vi.fn() }))

const EMPTY = { albums: [], songs: [], moreAlbums: false, moreSongs: false, loading: { songs: false, albums: false, people: false, lists: false }, error: false, stale: false }

const renderPicker = () => renderWithProviders(
    <ListMusicPicker initial={[]} max={100} onDone={() => {}} onClose={() => {}} />,
)

describe('ListMusicPicker', () => {
    beforeEach(() => {
        setReducedMotion(true)
        useSearchResults.mockReset()
        useSearchResults.mockReturnValue(EMPTY)
    })

    it('검색이 실패하면 결과 개수 대신 실패를 낭독', async () => {
        useSearchResults.mockReturnValue({ ...EMPTY, error: true })
        const { events } = renderPicker()

        await events.type(screen.getByRole('textbox', { name: '곡, 앨범 검색' }), 'aespa')

        expect(screen.getByText('검색하지 못했습니다')).toHaveAttribute('role', 'status')
        expect(screen.queryByText(/앨범 0개/)).toBeNull()
        expect(screen.getByRole('alert')).toHaveTextContent('검색하지 못했습니다. 잠시 후 다시 시도해 주세요.')
    })

    it('검색 결과가 있으면 곡을 앨범보다 먼저 보이고 개수를 낭독', async () => {
        useSearchResults.mockReturnValue({
            ...EMPTY,
            albums: [{ key: 'al-1', itunesId: 1, title: 'Armageddon', sub: 'aespa', cover: null }],
            songs: [{ key: 's-1', itunesId: 11, title: 'Supernova', artist: 'aespa', cover: null }],
        })
        const { events } = renderPicker()

        await events.type(screen.getByRole('textbox', { name: '곡, 앨범 검색' }), 'aespa')

        expect(screen.getByText('곡 1개, 앨범 1개')).toHaveAttribute('role', 'status')
        expect(screen.getAllByRole('heading', { level: 3 }).map((heading) => heading.textContent)).toEqual(['곡', '앨범'])
    })
})
