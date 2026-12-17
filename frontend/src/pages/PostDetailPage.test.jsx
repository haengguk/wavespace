import { screen, waitFor } from '@testing-library/react'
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

const renderPage = (user = AUTHOR) => renderWithProviders(<PostDetailPage />, {
    route: '/board/3',
    path: '/board/:postId',
    user,
})

const openMenu = async (events, label) => {
    await events.click(await screen.findByRole('button', { name: '더 보기' }))
    await events.click(screen.getByRole('menuitem', { name: label }))
}

const answerWith = (post) => api.get.mockImplementation((url) => Promise.resolve({
    data: url.startsWith('/api/board/3/comments') ? { content: [], last: true, totalElements: 0 } : post,
}))

describe('PostDetailPage 더 보기 메뉴', () => {
    beforeEach(() => {
        api.get.mockReset()
        api.delete.mockReset()
        answerWith(POST)
    })

    it('작성자는 메뉴에서 삭제를 고르고 한 번 더 확인해야 지워짐', async () => {
        api.delete.mockResolvedValue({})
        const { events, getLocation } = renderPage()

        await openMenu(events, '삭제')
        expect(api.delete).not.toHaveBeenCalled()
        await events.click(screen.getByRole('button', { name: '삭제' }))

        expect(api.delete).toHaveBeenCalledWith('/api/board/3')
        await waitFor(() => expect(getLocation().pathname).toBe('/community'))
    })

    it('다른 회원에게는 신고만 보임', async () => {
        const { events } = renderPage({ id: 9, username: 'other' })

        await events.click(await screen.findByRole('button', { name: '더 보기' }))
        expect(screen.getAllByRole('menuitem').map((item) => item.textContent)).toEqual(['신고'])
        await events.click(screen.getByRole('menuitem', { name: '신고' }))

        expect(await screen.findByRole('dialog')).toBeInTheDocument()
    })

    it('로그인 전에는 메뉴 단추가 없음', async () => {
        renderPage(null)

        expect(await screen.findByRole('heading', { level: 1, name: '원래 제목' })).toBeInTheDocument()
        expect(screen.queryByRole('button', { name: '더 보기' })).toBeNull()
    })
})

describe('PostDetailPage 첨부한 곡', () => {
    it('곡과 아티스트 화면으로 이어지고 미리듣기 단추가 붙음', async () => {
        answerWith({ ...POST, songId: 6, songTitle: 'Wonderwall', songArtist: 'Oasis', songItunesTrackId: 1525933490, songItunesArtistId: 512633 })
        renderPage()

        expect(await screen.findByRole('link', { name: 'Wonderwall' })).toHaveAttribute('href', '/songs/1525933490')
        expect(screen.getByRole('link', { name: 'Oasis' })).toHaveAttribute('href', '/artists/Oasis?id=512633')
        expect(screen.getByRole('button', { name: /Wonderwall.*미리듣기/ })).toBeInTheDocument()
    })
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

        await openMenu(events, '수정')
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

        await openMenu(events, '수정')
        await events.click(screen.getByRole('button', { name: '취소' }))

        expect(screen.queryByRole('heading', { name: '고친 내용을 버리시겠습니까?' })).toBeNull()
        expect(screen.queryByLabelText('본문')).toBeNull()
    })
})

describe('PostDetailPage 뒤로 단추', () => {
    beforeEach(() => {
        api.get.mockReset()
    })

    it('리스트·공연 상세처럼 돌아갈 곳 이름인 커뮤니티로 표시', async () => {
        answerWith(POST)
        renderPage(null)

        expect(await screen.findByRole('button', { name: '커뮤니티' })).toBeInTheDocument()
        expect(screen.queryByRole('button', { name: '뒤로' })).toBeNull()
    })

    it('주소로 바로 들어와 댓글로 내려간 뒤에도 앱 밖이 아니라 커뮤니티로 감', async () => {
        answerWith(POST)
        const { events, getLocation } = renderPage(null)

        await events.click(await screen.findByRole('link', { name: '댓글 0개 보기' }))
        expect(getLocation().hash).toBe('#comments')
        await events.click(screen.getByRole('button', { name: '커뮤니티' }))
        expect(getLocation().pathname).toBe('/community')
    })
})
