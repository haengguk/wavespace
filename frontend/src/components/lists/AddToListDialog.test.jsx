import { screen } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import api from '../../api/axios'
import { renderWithProviders } from '../../test/render'
import AddToListDialog from './AddToListDialog'

vi.mock('../../api/axios', () => ({ default: { get: vi.fn(), post: vi.fn() } }))

const renderDialog = () => renderWithProviders(
    <AddToListDialog type="SONG" itunesId={101} targetTitle="첫 곡" onClose={() => {}} />,
    { user: { id: 1, username: 'me' } },
)

describe('AddToListDialog 새 리스트 공개 범위', () => {
    beforeEach(() => {
        api.get.mockReset()
        api.post.mockReset()
        api.get.mockResolvedValue({ data: [] })
        api.post.mockImplementation((url) => Promise.resolve({ data: url === '/api/lists' ? { id: 9, title: '새벽' } : {} }))
    })

    it('기본은 공개로 만든다는 안내를 보여 주고 그대로 만들면 공개로 요청', async () => {
        const { events } = renderDialog()

        const title = await screen.findByLabelText('새 리스트 제목')
        const privateBox = screen.getByRole('checkbox', { name: '비공개로 만들기' })
        expect(privateBox).not.toBeChecked()
        expect(privateBox).toHaveAccessibleDescription('공개 리스트로 만들어 다른 사람의 탐색·피드·프로필에도 나옵니다.')

        await events.type(title, '새벽')
        await events.click(screen.getByRole('button', { name: '만들고 담기' }))

        expect(api.post).toHaveBeenCalledWith('/api/lists', { title: '새벽', description: '', ranked: false, private: false })
    })

    it('비공개로 만들기를 켜면 비공개로 요청하고 목록에 비공개로 표시', async () => {
        const { events } = renderDialog()

        await events.type(await screen.findByLabelText('새 리스트 제목'), '새벽')
        await events.click(screen.getByRole('checkbox', { name: '비공개로 만들기' }))
        expect(screen.getByRole('checkbox', { name: '비공개로 만들기' })).toHaveAccessibleDescription('나만 볼 수 있는 리스트로 만듭니다.')
        await events.click(screen.getByRole('button', { name: '만들고 담기' }))

        expect(api.post).toHaveBeenCalledWith('/api/lists', { title: '새벽', description: '', ranked: false, private: true })
        expect(await screen.findByText('비공개 · 1개')).toBeInTheDocument()
    })
})
