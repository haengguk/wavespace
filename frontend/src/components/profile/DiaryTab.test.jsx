import { screen, waitFor } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import api from '../../api/axios'
import { clearListSnapshots } from '../../hooks/useListSnapshot'
import { renderWithProviders } from '../../test/render'
import DiaryTab from './DiaryTab'

vi.mock('../../api/axios', () => ({ default: { get: vi.fn(), post: vi.fn(), put: vi.fn(), delete: vi.fn() } }))

const entry = (id, listenedOn, title) => ({ id, listenedOn, relisten: false, rating: 4, hasReviewText: false, reviewId: null, target: { type: 'SONG', itunesId: id, title, artist: 'Coldplay', imageUrl: null } })
const ENTRIES = [entry(1, '2026-12-11', 'Yellow'), entry(2, '2026-12-11', 'Clocks'), entry(3, '2026-11-30', 'Trouble')]

describe('DiaryTab', () => {
    beforeEach(() => {
        clearListSnapshots()
        api.get.mockReset()
        api.delete.mockReset()
        api.get.mockResolvedValue({ data: { content: ENTRIES, last: true } })
    })

    it('달마다 묶고 같은 날 둘째 줄은 날짜를 되풀이하지 않음', async () => {
        renderWithProviders(<DiaryTab userId={2} />)

        expect(await screen.findByRole('heading', { name: '2026년 12월' })).toBeInTheDocument()
        expect(screen.getByRole('heading', { name: '2026년 11월' })).toBeInTheDocument()
        expect(screen.getAllByText('11')).toHaveLength(1)
        expect(screen.queryByRole('button', { name: '더 보기' })).toBeNull()
    })

    it('내 기록은 더 보기 메뉴에서 확인을 거쳐 삭제', async () => {
        api.delete.mockResolvedValue({})
        const onRemoved = vi.fn()
        const { events } = renderWithProviders(<DiaryTab userId={1} mine onRemoved={onRemoved} />)

        await events.click((await screen.findAllByRole('button', { name: '더 보기' }))[1])
        await events.click(screen.getByRole('menuitem', { name: '삭제' }))
        expect(api.delete).not.toHaveBeenCalled()
        await events.click(screen.getByRole('button', { name: '삭제' }))

        await waitFor(() => expect(screen.queryByText('Clocks')).toBeNull())
        expect(screen.getByText('Yellow')).toBeInTheDocument()
        expect(onRemoved).toHaveBeenCalled()
    })
})
