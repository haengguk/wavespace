import { screen } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { useSearchResults } from '../../hooks/useSearchResults'
import { setReducedMotion } from '../../test/browserMocks'
import { renderWithProviders } from '../../test/render'
import PickDialog from './PickDialog'

vi.mock('../../hooks/useSearchResults', () => ({ useSearchResults: vi.fn() }))

const EMPTY = { albums: [], songs: [], error: false, stale: false }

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

        await events.type(screen.getByRole('textbox', { name: '앨범, 곡 검색' }), 'aespa')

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

        await events.type(screen.getByRole('textbox', { name: '앨범, 곡 검색' }), 'aespa')

        expect(screen.getByText('앨범 0개, 곡 1개')).toHaveAttribute('role', 'status')
    })

    it('입력칸 자체 외곽선 대신 입력 행 안쪽에 코발트 포커스 고리', () => {
        renderDialog()

        const input = screen.getByRole('textbox', { name: '앨범, 곡 검색' })
        expect(input).toHaveClass('focus-visible:outline-none')
        expect(input.parentElement).toHaveClass(
            'has-[input:focus-visible]:outline',
            'has-[input:focus-visible]:outline-2',
            'has-[input:focus-visible]:outline-offset-[-2px]',
            'has-[input:focus-visible]:outline-mb-accent',
        )
    })
})
