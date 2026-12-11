import { screen, waitFor } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import api from '../../api/axios'
import { renderWithProviders } from '../../test/render'
import CommentSection from './CommentSection'

vi.mock('../../api/axios', () => ({ default: { get: vi.fn(), post: vi.fn(), put: vi.fn(), delete: vi.fn() } }))

const COMMENTS = [
    { id: 1, content: '첫 댓글', username: 'listener', userId: 7, likeCount: 2, liked: false, createdAt: '2026-12-01T10:00:00' },
    { id: 2, content: '둘째 댓글', username: 'other', userId: 8, likeCount: 5, liked: true, createdAt: '2026-12-01T11:00:00' },
]

const renderComments = () => {
    api.get.mockResolvedValue({ data: { content: COMMENTS, last: true } })
    return renderWithProviders(
        <CommentSection baseUrl="/api/board/3" reportType="POST_COMMENT" withLikes />,
        { user: { id: 1, username: 'me' } },
    )
}

describe('CommentSection 댓글 좋아요', () => {
    beforeEach(() => {
        api.get.mockReset()
        api.post.mockReset()
    })

    it('좋아요는 그 댓글만 바로 바꾸고 댓글 목록을 다시 받지 않음', async () => {
        api.post.mockResolvedValue({ data: '' })
        const { events } = renderComments()

        await events.click(await screen.findByRole('button', { name: '댓글 좋아요 2' }))

        expect(api.post).toHaveBeenCalledWith('/api/board/3/comments/1/like')
        const liked = screen.getByRole('button', { name: '댓글 좋아요 3' })
        expect(liked).toHaveAttribute('aria-pressed', 'true')
        expect(screen.getByRole('button', { name: '댓글 좋아요 5' })).toHaveAttribute('aria-pressed', 'true')
        await waitFor(() => expect(api.post).toHaveBeenCalledTimes(1))
        expect(api.get).toHaveBeenCalledTimes(1)
    })

    it('응답에 좋아요 상태가 오면 그 값으로 확정', async () => {
        api.post.mockResolvedValue({ data: { liked: true, likeCount: 10 } })
        const { events } = renderComments()

        await events.click(await screen.findByRole('button', { name: '댓글 좋아요 2' }))

        expect(await screen.findByRole('button', { name: '댓글 좋아요 10' })).toHaveAttribute('aria-pressed', 'true')
    })

    it('취소 응답도 서버가 확정한 개수로 맞춰 그 사이 다른 사용자의 좋아요를 반영', async () => {
        // 서버 응답 형식: PostCommentLikeResponseDto { liked, likeCount }
        api.post.mockResolvedValue({ data: { liked: false, likeCount: 7 } })
        const { events } = renderComments()

        await events.click(await screen.findByRole('button', { name: '댓글 좋아요 5' }))

        expect(await screen.findByRole('button', { name: '댓글 좋아요 7' })).toHaveAttribute('aria-pressed', 'false')
        expect(api.post).toHaveBeenCalledWith('/api/board/3/comments/2/like')
        expect(screen.getByRole('button', { name: '댓글 좋아요 2' })).toHaveAttribute('aria-pressed', 'false')
        expect(api.get).toHaveBeenCalledTimes(1)
    })

    it('실패하면 그 댓글만 되돌리고 오류를 알림', async () => {
        api.post.mockRejectedValue(new Error('Network Error'))
        const { events } = renderComments()

        await events.click(await screen.findByRole('button', { name: '댓글 좋아요 5' }))

        expect(await screen.findByText('댓글 좋아요를 반영하지 못했습니다. 잠시 후 다시 시도해 주세요.')).toBeInTheDocument()
        expect(screen.getByRole('button', { name: '댓글 좋아요 5' })).toHaveAttribute('aria-pressed', 'true')
        expect(screen.getByRole('button', { name: '댓글 좋아요 2' })).toHaveAttribute('aria-pressed', 'false')
        expect(api.get).toHaveBeenCalledTimes(1)
    })
})

describe('CommentSection 댓글 작성 실패', () => {
    beforeEach(() => {
        api.get.mockReset()
        api.post.mockReset()
    })

    it('서버가 준 사유를 그대로 보여 주고 쓴 내용을 입력칸에 되돌림', async () => {
        api.post.mockRejectedValue({ response: { status: 400, data: { message: '댓글은 500자 이내로 입력해주세요.' } } })
        const { events } = renderComments()

        await events.type(await screen.findByRole('textbox', { name: '댓글' }), '긴 댓글')
        await events.click(screen.getByRole('button', { name: '등록' }))

        expect(await screen.findByText('댓글은 500자 이내로 입력해주세요.')).toBeInTheDocument()
        expect(screen.getByRole('textbox', { name: '댓글' })).toHaveValue('긴 댓글')
        expect(screen.queryByText('긴 댓글', { selector: 'p' })).toBeNull()
    })

    it('사유가 없으면 다시 시도하라고 안내', async () => {
        api.post.mockRejectedValue(new Error('Network Error'))
        const { events } = renderComments()

        await events.type(await screen.findByRole('textbox', { name: '댓글' }), '새 댓글')
        await events.click(screen.getByRole('button', { name: '등록' }))

        expect(await screen.findByText('댓글을 남기지 못했습니다. 잠시 후 다시 시도해 주세요.')).toBeInTheDocument()
    })
})

describe('CommentSection 댓글 접기', () => {
    const MANY = Array.from({ length: 7 }, (_, index) => ({ ...COMMENTS[0], id: index + 1, content: `댓글 본문 ${index + 1}` }))
    const renderFolded = (options) => {
        api.get.mockResolvedValue({ data: { content: MANY, last: true } })
        return renderWithProviders(
            <CommentSection baseUrl="/api/lists/3" reportType="LIST_COMMENT" foldAt={5} />,
            { user: { id: 1, username: 'me' }, ...options },
        )
    }

    beforeEach(() => {
        api.get.mockReset()
        api.post.mockReset()
    })

    it('처음에는 정한 수만 보이고, 더 보기를 누르면 나머지를 펼쳐 이어지는 댓글로 초점을 옮김', async () => {
        const { events } = renderFolded()

        expect(await screen.findByText('댓글 본문 5')).toBeInTheDocument()
        expect(screen.queryByText('댓글 본문 6')).not.toBeInTheDocument()

        await events.click(screen.getByRole('button', { name: '댓글 더 보기' }))
        expect(screen.getByText('댓글 본문 7')).toBeInTheDocument()
        expect(screen.getByText('댓글 본문 6').closest('li')).toHaveFocus()
        expect(screen.queryByRole('button', { name: '댓글 더 보기' })).not.toBeInTheDocument()
        expect(api.get).toHaveBeenCalledTimes(1)
    })

    it('접힌 동안 댓글을 남기면 펼쳐서 새 댓글을 보임', async () => {
        api.post.mockResolvedValue({ data: { ...COMMENTS[0], id: 8, content: '새로 남긴 댓글', username: 'me' } })
        const { events } = renderFolded()
        await screen.findByText('댓글 본문 5')

        await events.type(screen.getByRole('textbox', { name: '댓글' }), '새로 남긴 댓글')
        await events.click(screen.getByRole('button', { name: '등록' }))

        expect(await screen.findByText('새로 남긴 댓글', { selector: 'p' })).toBeInTheDocument()
    })

    it('특정 댓글을 가리키는 주소로 들어오면 접지 않음', async () => {
        Element.prototype.scrollIntoView = vi.fn()
        renderFolded({ route: '/lists/3#comment-7' })

        expect(await screen.findByText('댓글 본문 7')).toBeInTheDocument()
    })
})
