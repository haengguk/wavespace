import { screen, waitFor } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import api from '../../api/axios'
import { clearListSnapshots } from '../../hooks/useListSnapshot'
import { renderWithProviders } from '../../test/render'
import ListenLaterTab from './ListenLaterTab'

vi.mock('../../api/axios', () => ({ default: { get: vi.fn(), put: vi.fn(), delete: vi.fn() } }))

const ITEMS = [
    { target: { type: 'SONG', itunesId: 11, title: 'Yellow', artist: 'Coldplay', imageUrl: null } },
    { target: { type: 'ALBUM', itunesId: 22, title: 'Parachutes', artist: 'Coldplay', imageUrl: null } },
]

const removeButtons = () => screen.getAllByRole('button', { name: / 나중에 듣기 해제$/ })

describe('ListenLaterTab', () => {
    beforeEach(() => {
        clearListSnapshots()
        api.get.mockReset()
        api.put.mockReset()
        api.delete.mockReset()
        api.get.mockResolvedValue({ data: { content: ITEMS, last: true } })
    })

    it('해제 단추 이름에 대상 이름이 들어가고, 뺀 뒤 되돌리기로 같은 자리에 다시 담음', async () => {
        api.delete.mockResolvedValue({})
        api.put.mockResolvedValue({})
        const onRemoved = vi.fn()
        const onRestored = vi.fn()
        const { events } = renderWithProviders(<ListenLaterTab userId={1} mine onRemoved={onRemoved} onRestored={onRestored} />)

        await events.click(await screen.findByRole('button', { name: 'Yellow 나중에 듣기 해제' }))

        expect(api.delete).toHaveBeenCalledWith('/api/users/me/listen-later/song/11')
        expect(onRemoved).toHaveBeenCalled()
        expect(removeButtons().map((button) => button.getAttribute('aria-label'))).toEqual(['Parachutes 나중에 듣기 해제'])
        expect(screen.getByText('나중에 듣기에서 뺐습니다.')).toBeInTheDocument()

        await events.click(screen.getByRole('button', { name: '되돌리기' }))

        expect(api.put).toHaveBeenCalledWith('/api/users/me/listen-later/song/11')
        await waitFor(() => expect(removeButtons().map((button) => button.getAttribute('aria-label')))
            .toEqual(['Yellow 나중에 듣기 해제', 'Parachutes 나중에 듣기 해제']))
        expect(await screen.findByText('나중에 듣기로 되돌렸습니다.')).toBeInTheDocument()
        expect(onRestored).toHaveBeenCalledTimes(1)
    })

    it('되돌리기에 실패하면 오류 톤으로 알리고 목록은 뺀 그대로 둠', async () => {
        api.delete.mockResolvedValue({})
        api.put.mockRejectedValue({ response: { status: 500 } })
        const { events } = renderWithProviders(<ListenLaterTab userId={1} mine />)

        await events.click(await screen.findByRole('button', { name: 'Parachutes 나중에 듣기 해제' }))
        await events.click(screen.getByRole('button', { name: '되돌리기' }))

        expect(await screen.findByRole('alert')).toHaveTextContent('되돌리지 못했습니다. 잠시 후 다시 시도해 주세요.')
        expect(removeButtons()).toHaveLength(1)
    })

    it('다른 사람의 목록에는 해제 단추가 없음', async () => {
        renderWithProviders(<ListenLaterTab userId={2} />)

        expect(await screen.findByText('Yellow')).toBeInTheDocument()
        expect(screen.queryByRole('button', { name: / 나중에 듣기 해제$/ })).toBeNull()
    })
})
