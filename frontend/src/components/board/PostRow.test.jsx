import { screen } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import api from '../../api/axios'
import { renderWithProviders } from '../../test/render'
import PostRow from './PostRow'

vi.mock('../../api/axios', () => ({ default: { get: vi.fn(), post: vi.fn() } }))

const POST = {
    id: 16, title: '기타 소리가 좋아요', content: '본문', createdAt: '2026-11-28T05:45:00',
    userId: 11, username: 'june_notes', avatarPath: null, likeCount: 2, commentCount: 1, liked: false,
    songTitle: 'Hotline Bling', songArtist: 'Drake', songImageUrl: null,
}

const renderRow = (options) => renderWithProviders(<ul><PostRow post={POST} now={Date.parse('2026-12-05T00:00:00')} /></ul>, options)

describe('PostRow', () => {
    beforeEach(() => {
        api.post.mockReset()
    })

    it('작성자는 프로필로, 댓글은 글의 댓글 위치로, 제목은 글로 연결', () => {
        renderRow()

        expect(screen.getByRole('link', { name: 'june_notes' })).toHaveAttribute('href', '/users/11')
        expect(screen.getByRole('link', { name: '댓글 1개 보기' })).toHaveAttribute('href', '/board/16#comments')
        expect(screen.getByRole('link', { name: /기타 소리가 좋아요/ })).toHaveAttribute('href', '/board/16')
    })

    it('로그인하면 목록에서 바로 좋아요를 누르고 글로 이동하지 않음', async () => {
        api.post.mockResolvedValue({ data: {} })
        const { events, getLocation } = renderRow({ user: { id: 1, username: 'me' }, route: '/board' })

        await events.click(screen.getByRole('button', { name: '좋아요 2' }))

        expect(api.post).toHaveBeenCalledWith('/api/board/16/like')
        expect(screen.getByRole('button', { name: '좋아요 3' })).toHaveAttribute('aria-pressed', 'true')
        expect(getLocation().pathname).toBe('/board')
    })

    it('비로그인으로 좋아요를 누르면 로그인 화면으로', async () => {
        const { events, getLocation } = renderRow({ route: '/board' })

        await events.click(screen.getByRole('button', { name: '좋아요 2' }))

        expect(api.post).not.toHaveBeenCalled()
        expect(getLocation().pathname).toBe('/login')
    })
})
