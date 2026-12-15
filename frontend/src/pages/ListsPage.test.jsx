import { screen, within } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import api from '../api/axios'
import { renderWithProviders } from '../test/render'
import ListsPage from './ListsPage'

vi.mock('../api/axios', () => ({ default: { get: vi.fn() } }))

const LIST = {
    id: 5, title: '라디오헤드 입문 순서', description: '처음 듣는 사람에게 권하는 순서', ranked: true, private: false,
    itemCount: 5, likeCount: 1200, commentCount: 3, previewImages: [], owner: { id: 2, username: 'june_notes', avatarPath: null },
}

describe('ListsPage', () => {
    beforeEach(() => {
        api.get.mockReset()
        api.get.mockResolvedValue({ data: { content: [LIST], last: true } })
    })

    it('리스트마다 한 줄에 제목·설명·작성자·항목 수·반응을 보이고 각각 이어짐', async () => {
        renderWithProviders(<ListsPage />, { route: '/lists' })

        const title = await screen.findByRole('link', { name: LIST.title })
        expect(title).toHaveAttribute('href', '/lists/5')
        const row = title.closest('li')
        expect(row).toHaveTextContent('처음 듣는 사람에게 권하는 순서')
        expect(row).toHaveTextContent('june_notes · 항목 5개 · 순위 리스트')
        expect(row).toHaveTextContent('좋아요1,200')
        expect(within(row).getByRole('link', { name: 'june_notes' })).toHaveAttribute('href', '/users/2')
        expect(within(row).getByRole('link', { name: '댓글 3개' })).toHaveAttribute('href', '/lists/5#comments')
    })

    it('최신순으로 바꾸면 주소에 남기고 다시 읽음', async () => {
        const { events, getLocation } = renderWithProviders(<ListsPage />, { route: '/lists' })
        await screen.findByRole('link', { name: LIST.title })

        await events.click(screen.getByRole('radio', { name: '최신순' }))
        expect(getLocation().search).toBe('?sort=recent')
        expect(await screen.findByRole('heading', { level: 1, name: '최근 리스트' })).toBeInTheDocument()
        expect(api.get.mock.calls.at(-1)[0]).toBe('/api/lists?sort=recent')
    })
})
