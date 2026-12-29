import { act, screen, waitFor, within } from '@testing-library/react'
import { Link, Route, Routes, useNavigate } from 'react-router-dom'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import api from '../../api/axios'
import { renderWithProviders } from '../../test/render'
import { clearScrollPositions, rememberScroll, scrollKeyOf } from '../../utils/scrollPositions'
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

describe('CommentSection 운영자 댓글', () => {
    it('서버가 운영자로 알려 준 댓글에만 표시를 붙이고 이름이 같아 보여도 회원에는 없음', async () => {
        api.get.mockResolvedValue({ data: { content: [
            { ...COMMENTS[0], username: 'wavespace', operator: true },
            { ...COMMENTS[1], username: 'wavespaces', operator: false },
        ], last: true } })
        renderWithProviders(<CommentSection baseUrl="/api/board/3" reportType="POST_COMMENT" withLikes />, { user: null })

        const operator = (await screen.findByText('첫 댓글')).closest('li')
        const member = screen.getByText('둘째 댓글').closest('li')
        expect(within(operator).getByText('운영자')).toBeInTheDocument()
        expect(within(member).queryByText('운영자')).toBeNull()
    })
})

describe('CommentSection 관리자 숨기기', () => {
    beforeEach(() => {
        api.get.mockReset()
        api.post.mockReset()
    })

    it('남의 댓글을 숨기면 그 댓글만 빠지고 부모가 댓글 수를 다시 읽음', async () => {
        api.get.mockResolvedValue({ data: { content: COMMENTS, last: true } })
        api.post.mockResolvedValue({})
        const onChanged = vi.fn()
        const { events } = renderWithProviders(
            <CommentSection baseUrl="/api/board/3" reportType="POST_COMMENT" withLikes onChanged={onChanged} />,
            { user: { id: 1, username: 'wavespace', role: 'ADMIN' } },
        )
        const row = (await screen.findByText('첫 댓글')).closest('li')
        await events.click(within(row).getByRole('button', { name: '더 보기' }))
        await events.click(screen.getByRole('menuitem', { name: '숨기기' }))
        expect(screen.getByRole('dialog', { name: '이 댓글을 숨기시겠습니까?' })).toBeInTheDocument()
        await events.click(screen.getByRole('button', { name: '숨기기' }))

        expect(api.post).toHaveBeenCalledWith('/api/admin/content/hide', { targetType: 'POST_COMMENT', targetId: 1, note: null })
        await waitFor(() => expect(screen.queryByText('첫 댓글')).toBeNull())
        expect(screen.getByText('둘째 댓글')).toBeInTheDocument()
        expect(onChanged).toHaveBeenCalledTimes(1)
    })
})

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

describe('CommentSection 댓글 등록', () => {
    beforeEach(() => {
        api.get.mockReset()
        api.post.mockReset()
    })

    it('보낸 댓글은 사진·좋아요 줄까지 갖춰 바로 보이고, 응답이 와도 같은 줄로 이어짐', async () => {
        let answer
        api.post.mockImplementation(() => new Promise((resolve) => { answer = resolve }))
        const { events } = renderComments()
        await events.type(await screen.findByRole('textbox', { name: '댓글' }), '새 댓글')
        await events.click(screen.getByRole('button', { name: '등록' }))

        const row = screen.getByText('새 댓글', { selector: 'p' }).closest('li')
        expect(within(row).getByRole('button', { name: '댓글 좋아요 0' })).toBeDisabled()

        await act(async () => answer({ data: { id: 3, content: '새 댓글', username: 'me', userId: 1, likeCount: 0, liked: false, createdAt: '2026-12-20T10:00:00' } }))
        expect(screen.getByText('새 댓글', { selector: 'p' }).closest('li')).toBe(row)
        expect(row).toHaveAttribute('id', 'comment-3')
        expect(within(row).getByRole('button', { name: '댓글 좋아요 0' })).toBeEnabled()
        expect(within(row).getByRole('button', { name: '더 보기' })).toBeInTheDocument()
    })
})

describe('CommentSection 댓글 링크', () => {
    it('뒤로 가기로 돌아온 화면에서도 새로 누른 댓글 링크는 이동', async () => {
        clearScrollPositions()
        Element.prototype.scrollIntoView = vi.fn()
        api.get.mockReset()
        api.get.mockResolvedValue({ data: { content: COMMENTS, last: true } })
        rememberScroll(scrollKeyOf({ key: 'default', pathname: '/board/3', search: '' }), 400)
        function Away() {
            const navigate = useNavigate()
            return <button type="button" onClick={() => navigate(-1)}>뒤로</button>
        }
        const { events } = renderWithProviders(
            <Routes>
                <Route path="/board/3" element={<><Link to="#comments">댓글로</Link><Link to="/away">나가기</Link><CommentSection baseUrl="/api/board/3" reportType="POST_COMMENT" /></>} />
                <Route path="/away" element={<Away />} />
            </Routes>,
            { route: '/board/3' },
        )
        await events.click(await screen.findByRole('link', { name: '나가기' }))
        await events.click(screen.getByRole('button', { name: '뒤로' }))
        expect(await screen.findByText('첫 댓글')).toBeInTheDocument()
        expect(Element.prototype.scrollIntoView).not.toHaveBeenCalled()

        await events.click(screen.getByRole('link', { name: '댓글로' }))
        expect(Element.prototype.scrollIntoView).toHaveBeenCalledWith(expect.objectContaining({ block: 'start' }))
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

describe('CommentSection 새 댓글 칸 높이', () => {
    // 줄 수만큼 늘어나는 내용 높이 흉내. 한 줄 36px, 줄마다 26px
    const mockLines = () => vi.spyOn(HTMLTextAreaElement.prototype, 'scrollHeight', 'get')
        .mockImplementation(function lines() { return 10 + this.value.split('\n').length * 26 })

    it('한 줄로 시작해 쓰는 만큼 늘어나고, 등록하면 한 줄로 돌아감', async () => {
        mockLines()
        api.post.mockResolvedValue({ data: { id: 3, content: '한 줄', username: 'me', userId: 1, createdAt: '2026-12-17T10:00:00' } })
        const { events } = renderComments()
        const field = await screen.findByRole('textbox', { name: '댓글' })

        expect(field).toHaveAttribute('rows', '1')
        expect(field).toHaveStyle({ height: '36px' })

        await events.type(field, '한 줄{Enter}두 줄{Enter}세 줄')
        expect(field).toHaveStyle({ height: '88px' })

        await events.click(screen.getByRole('button', { name: '등록' }))
        await waitFor(() => expect(field).toBeEnabled())
        expect(field).toHaveValue('')
        expect(field).toHaveStyle({ height: '36px' })
    })

    it('등록에 실패해 글을 되돌리면 높이도 되돌림', async () => {
        mockLines()
        api.post.mockRejectedValue(new Error('Network Error'))
        const { events } = renderComments()
        const field = await screen.findByRole('textbox', { name: '댓글' })

        await events.type(field, '한 줄{Enter}두 줄')
        await events.click(screen.getByRole('button', { name: '등록' }))

        await waitFor(() => expect(field).toHaveValue('한 줄\n두 줄'))
        expect(field).toHaveStyle({ height: '62px' })
    })

    it('작게 보이는 등록 단추도 눌리는 높이는 44px', async () => {
        renderComments()

        // 보이는 36px(h-9)에 위아래 4px씩 가상 요소
        expect(await screen.findByRole('button', { name: '등록' })).toHaveClass('h-9', 'before:-inset-y-1')
    })
})

describe('CommentSection 댓글 없음', () => {
    it.each([
        ['회원에게는 첫 댓글을 권하고', { id: 1, username: 'me' }, '아직 댓글이 없습니다. 첫 댓글을 남겨 보세요.'],
        ['남길 수 없는 비로그인에게는 없다고만 알림', null, '아직 댓글이 없습니다.'],
    ])('%s', async (_name, user, copy) => {
        api.get.mockResolvedValue({ data: { content: [], last: true } })
        renderWithProviders(<CommentSection baseUrl="/api/board/3" reportType="POST_COMMENT" />, { user })
        await waitFor(() => expect(api.get).toHaveBeenCalled())

        expect(screen.getByText(/아직 댓글이 없습니다/).textContent).toBe(copy)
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

describe('CommentSection 댓글 더 보기 메뉴', () => {
    const MINE = [
        { id: 1, content: '내 댓글', username: 'me', userId: 1, likeCount: 0, liked: false, createdAt: '2026-12-01T10:00:00' },
        { id: 2, content: '남의 댓글', username: 'other', userId: 8, likeCount: 0, liked: false, createdAt: '2026-12-01T11:00:00' },
        { id: 3, content: '탈퇴한 회원 댓글', username: null, userId: null, likeCount: 0, liked: false, createdAt: '2026-12-01T12:00:00' },
    ]
    const renderMenu = (user = { id: 1, username: 'me' }) => {
        api.get.mockResolvedValue({ data: { content: MINE, last: true } })
        return renderWithProviders(<CommentSection baseUrl="/api/board/3" reportType="POST_COMMENT" withLikes />, { user })
    }
    const rowOf = async (text) => (await screen.findByText(text)).closest('li')
    const openMenuIn = async (events, row) => {
        await events.click(within(row).getByRole('button', { name: '더 보기' }))
        return screen.getAllByRole('menuitem').map((item) => item.textContent)
    }

    beforeEach(() => {
        api.get.mockReset()
        api.put.mockReset()
        api.delete.mockReset()
    })

    it('수정·삭제·신고는 단추로 늘어놓지 않고 메뉴에만 둠', async () => {
        renderMenu()
        await rowOf('내 댓글')

        expect(screen.queryByRole('button', { name: '수정' })).toBeNull()
        expect(screen.queryByRole('button', { name: '삭제' })).toBeNull()
        expect(screen.queryByRole('button', { name: '신고' })).toBeNull()
        expect(screen.getAllByRole('button', { name: '더 보기' })[0]).toHaveAttribute('aria-haspopup', 'menu')
    })

    it('내 댓글은 수정·삭제, 삭제는 한 번 더 확인한 뒤 지움', async () => {
        api.delete.mockResolvedValue({})
        const { events } = renderMenu()
        const row = await rowOf('내 댓글')

        expect(await openMenuIn(events, row)).toEqual(['수정', '삭제'])
        await events.click(screen.getByRole('menuitem', { name: '삭제' }))
        expect(api.delete).not.toHaveBeenCalled()
        await events.click(within(row).getByRole('button', { name: '삭제' }))

        expect(api.delete).toHaveBeenCalledWith('/api/board/3/comments/1')
        await waitFor(() => expect(screen.queryByText('내 댓글')).toBeNull())
    })

    it('수정을 취소하면 초점이 더 보기 단추로 돌아옴', async () => {
        const { events } = renderMenu()
        const row = await rowOf('내 댓글')

        await openMenuIn(events, row)
        await events.click(screen.getByRole('menuitem', { name: '수정' }))
        expect(screen.getByRole('textbox', { name: '댓글 수정' })).toHaveFocus()
        expect(within(row).queryByRole('button', { name: '더 보기' })).toBeNull()
        await events.click(within(row).getByRole('button', { name: '취소' }))

        expect(within(row).getByRole('button', { name: '더 보기' })).toHaveFocus()
    })

    it('남의 댓글은 신고만, 고르면 신고 창을 엶', async () => {
        const { events } = renderMenu()
        const row = await rowOf('남의 댓글')

        expect(await openMenuIn(events, row)).toEqual(['신고'])
        await events.click(screen.getByRole('menuitem', { name: '신고' }))

        expect(screen.getByRole('heading', { name: '콘텐츠 신고' })).toBeInTheDocument()
    })

    it('로그인 전에는 탈퇴한 회원 댓글을 포함해 더 보기 단추가 없음', async () => {
        renderMenu(null)
        await rowOf('탈퇴한 회원 댓글')

        expect(screen.queryByRole('button', { name: '더 보기' })).toBeNull()
    })
})

describe('CommentSection 모양', () => {
    const renderLines = (props) => {
        api.get.mockResolvedValue({ data: { content: COMMENTS, last: true } })
        return renderWithProviders(<CommentSection baseUrl="/api/board/3" reportType="POST_COMMENT" withLikes count={2} {...props} />, { user: { id: 1, username: 'me' } })
    }

    beforeEach(() => {
        api.get.mockReset()
        api.post.mockReset()
    })

    it('제목은 화면 읽기에만 두고 회색 상자를 쓰지 않음', async () => {
        const { container } = renderLines()
        await screen.findByText(COMMENTS[0].content)

        expect(screen.getByRole('heading', { name: '댓글 2' })).toHaveClass('sr-only')
        expect(container.querySelector('.mb-tile')).toBeNull()
    })

    it('등록은 비어 있어도 켜 두고, 누르면 보내는 대신 입력칸으로', async () => {
        const { events } = renderLines()
        const submit = screen.getByRole('button', { name: '등록' })
        expect(submit).toBeEnabled()

        await events.type(screen.getByRole('textbox', { name: '댓글' }), '   ')
        await events.click(submit)

        expect(api.post).not.toHaveBeenCalled()
        expect(screen.getByRole('textbox', { name: '댓글' })).toHaveFocus()
        expect(screen.getByRole('textbox', { name: '댓글' })).toHaveValue('')
    })

    it('titled면 제목이 화면에 보임', async () => {
        renderLines({ titled: true })
        await screen.findByText(COMMENTS[0].content)

        expect(screen.getByRole('heading', { name: '댓글 2' })).not.toHaveClass('sr-only')
    })
})
