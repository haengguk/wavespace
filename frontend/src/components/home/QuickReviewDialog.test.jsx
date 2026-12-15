import { screen } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { useSearchResults } from '../../hooks/useSearchResults'
import { setReducedMotion } from '../../test/browserMocks'
import { renderWithProviders } from '../../test/render'
import QuickReviewDialog from './QuickReviewDialog'

vi.mock('../../api/axios', () => ({ default: { get: vi.fn(), post: vi.fn(), put: vi.fn() } }))
vi.mock('../../hooks/useSearchResults', () => ({ useSearchResults: vi.fn() }))

const EMPTY = { albums: [], songs: [], error: false, stale: false }

describe('QuickReviewDialog', () => {
    beforeEach(() => {
        setReducedMotion(true)
        useSearchResults.mockReset()
        useSearchResults.mockReturnValue(EMPTY)
    })

    it('검색이 실패하면 결과 개수 대신 실패를 낭독', async () => {
        useSearchResults.mockReturnValue({ ...EMPTY, error: true })
        const { events } = renderWithProviders(<QuickReviewDialog onClose={() => {}} />)

        await events.type(screen.getByRole('searchbox', { name: '곡, 앨범 검색' }), 'aespa')

        expect(screen.getByText('검색하지 못했습니다')).toHaveAttribute('role', 'status')
        expect(screen.queryByText(/앨범 0개/)).toBeNull()
        expect(screen.getByRole('alert')).toHaveTextContent('검색하지 못했습니다. 잠시 후 다시 시도해 주세요.')
    })

    it('검색어를 입력하면 공용 지우기 단추가 나오고, 누르면 비우고 입력칸으로 초점 복귀', async () => {
        const { events } = renderWithProviders(<QuickReviewDialog onClose={() => {}} />)
        const input = screen.getByRole('searchbox', { name: '곡, 앨범 검색' })
        expect(screen.queryByRole('button', { name: '입력 지우기' })).toBeNull()

        await events.type(input, 'zzz')
        await events.click(screen.getByRole('button', { name: '입력 지우기' }))

        expect(input).toHaveValue('')
        expect(input).toHaveFocus()
        expect(screen.queryByRole('button', { name: '입력 지우기' })).toBeNull()
    })

    it('맞는 결과가 없으면 없다고 낭독', async () => {
        const { events } = renderWithProviders(<QuickReviewDialog onClose={() => {}} />)

        await events.type(screen.getByRole('searchbox', { name: '곡, 앨범 검색' }), 'zzz')

        expect(screen.getByText('맞는 결과가 없습니다')).toHaveAttribute('role', 'status')
    })
})
