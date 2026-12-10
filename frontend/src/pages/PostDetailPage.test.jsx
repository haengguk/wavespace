import { screen } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import api from '../api/axios'
import { renderWithProviders } from '../test/render'
import PostDetailPage from './PostDetailPage'

vi.mock('../api/axios', () => ({ default: { get: vi.fn(), post: vi.fn(), put: vi.fn(), delete: vi.fn() } }))

const AUTHOR = { id: 7, username: 'june_notes' }
const POST = {
    id: 3,
    title: '원래 제목',
    content: '원래 본문',
    userId: AUTHOR.id,
    username: AUTHOR.username,
    createdAt: '2026-12-01T10:00:00',
    likeCount: 0,
    liked: false,
    commentCount: 0,
}

const renderPage = () => renderWithProviders(<PostDetailPage />, {
    route: '/board/3',
    path: '/board/:postId',
    user: AUTHOR,
})

describe('PostDetailPage 글 수정 취소', () => {
    beforeEach(() => {
        api.get.mockReset()
        api.get.mockImplementation((url) => Promise.resolve({
            data: url.startsWith('/api/board/3/comments') ? { content: [], last: true, totalElements: 0 } : POST,
        }))
    })

    it('고친 내용이 있으면 취소를 눌러도 바로 버리지 않고 확인한 뒤 버림', async () => {
        const { events } = renderPage()

        await events.click(await screen.findByRole('button', { name: '수정' }))
        await events.type(screen.getByLabelText('본문'), ' 고침')
        await events.click(screen.getByRole('button', { name: '취소' }))

        expect(screen.getByRole('heading', { name: '고친 내용을 버리시겠습니까?' })).toBeInTheDocument()
        expect(screen.getByLabelText('본문')).toHaveValue('원래 본문 고침')

        await events.click(screen.getByRole('button', { name: '계속 수정' }))
        expect(screen.queryByRole('heading', { name: '고친 내용을 버리시겠습니까?' })).toBeNull()
        expect(screen.getByLabelText('본문')).toHaveValue('원래 본문 고침')

        await events.click(screen.getByRole('button', { name: '취소' }))
        await events.click(screen.getByRole('button', { name: '고친 내용 버리기' }))
        expect(screen.queryByLabelText('본문')).toBeNull()
        expect(screen.getByRole('heading', { level: 1, name: '원래 제목' })).toBeInTheDocument()
    })

    it('고친 내용이 없으면 확인 없이 바로 수정을 닫음', async () => {
        const { events } = renderPage()

        await events.click(await screen.findByRole('button', { name: '수정' }))
        await events.click(screen.getByRole('button', { name: '취소' }))

        expect(screen.queryByRole('heading', { name: '고친 내용을 버리시겠습니까?' })).toBeNull()
        expect(screen.queryByLabelText('본문')).toBeNull()
    })
})
