import { screen } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { useSearchResults } from '../../hooks/useSearchResults'
import { setReducedMotion } from '../../test/browserMocks'
import { renderWithProviders } from '../../test/render'
import PickDialog from './PickDialog'

vi.mock('../../hooks/useSearchResults', () => ({ useSearchResults: vi.fn() }))

const EMPTY = { albums: [], songs: [], loading: { songs: false, albums: false, people: false, lists: false }, error: false, stale: false }

const renderDialog = () => renderWithProviders(
    <PickDialog title="인생 음악 고르기" takenKeys={new Set()} onPick={() => {}} onClose={() => {}} />,
)

describe('PickDialog', () => {
    beforeEach(() => {
        setReducedMotion(true)
        useSearchResults.mockReset()
        useSearchResults.mockReturnValue(EMPTY)
    })

    it('검색이 실패하면 결과 개수 대신 실패를 낭독', async () => {
        useSearchResults.mockReturnValue({ ...EMPTY, error: true })
        const { events } = renderDialog()

        await events.type(screen.getByRole('textbox', { name: '곡, 앨범 검색' }), 'aespa')

        expect(screen.getByText('검색하지 못했습니다')).toHaveAttribute('role', 'status')
        expect(screen.queryByText(/앨범 0개/)).toBeNull()
        expect(screen.getByRole('alert')).toHaveTextContent('검색하지 못했습니다. 잠시 후 다시 시도해 주세요.')
    })

    it('검색 결과가 있으면 개수를 낭독', async () => {
        useSearchResults.mockReturnValue({
            ...EMPTY,
            songs: [{ key: 's-1', itunesId: 11, title: 'Supernova', artist: 'aespa', cover: null }],
        })
        const { events } = renderDialog()

        await events.type(screen.getByRole('textbox', { name: '곡, 앨범 검색' }), 'aespa')

        expect(screen.getByText('곡 1개, 앨범 0개')).toHaveAttribute('role', 'status')
    })

    it('곡을 앨범보다 먼저 보이고, 한쪽만 실패하면 빠진 쪽을 알리며, 앨범을 기다리는 동안은 결과가 없다고 하지 않음', async () => {
        const song = { key: 's-1', itunesId: '11', title: 'Supernova', artist: 'aespa', cover: null }
        const search = async (overrides) => {
            useSearchResults.mockReturnValue({ ...EMPTY, ...overrides })
            const view = renderDialog()
            await view.events.type(screen.getByRole('textbox', { name: '곡, 앨범 검색' }), 'aespa')
            return view
        }
        const both = await search({ songs: [song], albums: [{ key: 'c-1', itunesId: '1', title: 'Armageddon', sub: 'aespa', cover: null }] })
        expect(screen.getAllByRole('heading', { level: 3 }).map((heading) => heading.textContent)).toEqual(['곡', '앨범'])
        both.unmount()

        const failed = await search({ songs: [song], albumsError: true })
        expect(screen.getByRole('alert')).toHaveTextContent('앨범을 불러오지 못했습니다. 잠시 후 다시 시도해 주세요.')
        failed.unmount()

        await search({ loading: { ...EMPTY.loading, albums: true } })
        expect(screen.queryByText(/맞는 결과가 없습니다/)).toBeNull()
        expect(screen.getByText('검색 중입니다')).toHaveAttribute('role', 'status')
    })

    it('곡만 고르는 창은 앨범을 찾지 않음', () => {
        renderWithProviders(<PickDialog title="첨부할 곡 찾기" types={['SONG']} takenKeys={new Set()} onPick={() => {}} onClose={() => {}} />)

        expect(useSearchResults).toHaveBeenLastCalledWith('', { albumLimit: 0 })
    })

    it('입력칸 외곽선 없이 회색 입력 면의 진한 고리로 포커스 표시', () => {
        renderDialog()

        const input = screen.getByRole('textbox', { name: '곡, 앨범 검색' })
        expect(input).toHaveClass('focus:outline-none')
        expect(input.closest('label')).toHaveClass('rounded-[12px]', 'bg-mb-surface-2', 'ring-2', 'ring-transparent', 'has-[:is(input,textarea):focus]:ring-mb-text')
    })
})
