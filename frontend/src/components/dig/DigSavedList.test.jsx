import { screen, waitFor } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import api from '../../api/axios'
import { clearListSnapshots } from '../../hooks/useListSnapshot'
import { renderWithProviders } from '../../test/render'
import DigSavedList from './DigSavedList'

vi.mock('../../api/axios', () => ({ default: { get: vi.fn(), put: vi.fn(), delete: vi.fn() } }))

const ITEMS = [
    { song: { itunesTrackId: 11, title: 'Yellow', artist: 'Coldplay', imageUrl: null }, inListenLater: false },
    { song: { itunesTrackId: 22, title: 'Clocks', artist: 'Coldplay', imageUrl: null }, inListenLater: false },
]

const removeLabels = () => screen.getAllByRole('button', { name: / 담은 곡에서 빼기$/ }).map((button) => button.getAttribute('aria-label'))

describe('DigSavedList 빼기 되돌리기', () => {
    beforeEach(() => {
        clearListSnapshots()
        api.get.mockReset()
        api.put.mockReset()
        api.get.mockResolvedValue({ data: { content: ITEMS, last: true } })
        api.put.mockResolvedValue({})
    })

    it('뺀 곡을 되돌리면 원래 자리에 다시 넣고 되돌렸다고 알림', async () => {
        const { events } = renderWithProviders(<DigSavedList />)

        await events.click(await screen.findByRole('button', { name: 'Yellow 담은 곡에서 빼기' }))
        expect(removeLabels()).toEqual(['Clocks 담은 곡에서 빼기'])

        await events.click(screen.getByRole('button', { name: '되돌리기' }))

        expect(api.put).toHaveBeenLastCalledWith('/api/dig/feedback/11', { action: 'SAVE', source: null })
        await waitFor(() => expect(removeLabels()).toEqual(['Yellow 담은 곡에서 빼기', 'Clocks 담은 곡에서 빼기']))
        expect(await screen.findByText('담은 곡으로 되돌렸습니다.')).toBeInTheDocument()
    })
})
