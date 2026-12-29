import { screen, waitFor } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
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

    it('관리자가 남의 글을 숨기면 커뮤니티로 나감', async () => {
        api.post.mockResolvedValue({})
        const { events, getLocation } = renderPage({ id: 9, username: 'wavespace', role: 'ADMIN' })

        await openMenu(events, '숨기기')
        await events.click(screen.getByRole('button', { name: '숨기기' }))

        expect(api.post).toHaveBeenCalledWith('/api/admin/content/hide', { targetType: 'POST', targetId: 3, note: null })
        await waitFor(() => expect(getLocation().pathname).toBe('/community'))
        expect(api.delete).not.toHaveBeenCalled()
    })

    it('로그인 전에는 메뉴 단추가 없음', async () => {
        renderPage(null)

        expect(await screen.findByRole('heading', { level: 1, name: '원래 제목' })).toBeInTheDocument()
        expect(screen.queryByRole('button', { name: '더 보기' })).toBeNull()
    })
})

describe('PostDetailPage 작성자', () => {
    beforeEach(() => { api.get.mockReset() })

    it('운영자 글은 이름 옆에 표시가 있고 팔로우 단추가 없음', async () => {
        answerWith({ ...POST, username: 'wavespace', operator: true })
        renderPage({ id: 9, username: 'other' })

        expect(await screen.findByText('운영자')).toBeInTheDocument()
        expect(screen.queryByRole('button', { name: /팔로우/ })).toBeNull()
    })

    it('회원 글은 표시 없이 팔로우 단추가 있음', async () => {
        answerWith(POST)
        renderPage({ id: 9, username: 'other' })

        expect(await screen.findByRole('button', { name: /팔로우/ })).toBeInTheDocument()
        expect(screen.queryByText('운영자')).toBeNull()
    })
})

describe('PostDetailPage 공지', () => {
    const ADMIN = { ...AUTHOR, role: 'ADMIN' }
    const menuLabels = () => screen.getAllByRole('menuitem').map((item) => item.textContent)

    beforeEach(() => {
        api.get.mockReset()
        api.put.mockReset()
        api.delete.mockReset()
    })

    it('공지로 올린 글은 작성자 이름 아래에 공지로 표시', async () => {
        answerWith({ ...POST, notice: true })
        renderPage(null)

        expect(await screen.findByText('공지')).toBeInTheDocument()
    })

    it('관리자는 내 글을 공지로 올리고 다시 내림', async () => {
        answerWith(POST)
        api.put.mockResolvedValue({})
        api.delete.mockResolvedValue({})
        const { events } = renderPage(ADMIN)

        await openMenu(events, '공지로 올리기')
        expect(api.put).toHaveBeenCalledWith('/api/admin/posts/3/notice')
        expect(await screen.findByText('공지')).toBeInTheDocument()

        await openMenu(events, '공지 내리기')
        expect(api.delete).toHaveBeenCalledWith('/api/admin/posts/3/notice')
        await waitFor(() => expect(screen.queryByText('공지')).toBeNull())
    })

    it('올리지 못하면 이유를 알리고 표시는 그대로 둠', async () => {
        answerWith(POST)
        api.put.mockRejectedValue({ response: { data: { message: '공지는 최대 3개까지 올릴 수 있습니다. 기존 공지를 먼저 내려 주세요.' } } })
        const { events } = renderPage(ADMIN)

        await openMenu(events, '공지로 올리기')

        expect(await screen.findByText(/공지는 최대 3개까지/)).toBeInTheDocument()
        expect(screen.queryByText('공지')).toBeNull()
    })

    it('일반 회원의 메뉴에는 공지가 없음', async () => {
        answerWith(POST)
        const { events } = renderPage()

        await events.click(await screen.findByRole('button', { name: '더 보기' }))

        expect(menuLabels()).toEqual(['수정', '삭제'])
    })
})

describe('PostDetailPage 첨부한 곡', () => {
    it('곡과 아티스트 화면으로 이어지고 미리듣기 단추가 붙음', async () => {
        answerWith({ ...POST, songId: 6, songTitle: 'Wonderwall', songArtist: 'Oasis', songItunesTrackId: 1525933490, songItunesArtistId: 512633 })
        renderPage()

        const song = await screen.findByRole('link', { name: 'Wonderwall' })
        expect(song).toHaveAttribute('href', '/songs/1525933490')
        expect(song.closest('.mb-tile')).toBeNull()
        expect(screen.getByRole('link', { name: 'Oasis' })).toHaveAttribute('href', '/artists/Oasis?id=512633')
        expect(screen.getByRole('button', { name: /Wonderwall.*미리듣기/ })).toBeInTheDocument()
    })
})

describe('PostDetailPage 본문의 주소', () => {
    it('YouTube 영상은 본문과 첨부 곡 사이에 놓이고, 주소도 본문에 링크로 남음', async () => {
        answerWith({ ...POST, content: '이거 좋아요 https://youtu.be/_TOu_1zVCUk', songId: 6, songTitle: 'Wonderwall', songArtist: 'Oasis', songItunesTrackId: 1525933490 })
        renderPage()

        const link = await screen.findByRole('link', { name: 'https://youtu.be/_TOu_1zVCUk(새 창)' })
        const video = screen.getByRole('button', { name: '원래 제목 영상 재생' })
        const song = screen.getByRole('link', { name: 'Wonderwall' })
        expect(link.compareDocumentPosition(video) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
        expect(video.compareDocumentPosition(song) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
    })

    it('영상이 없는 글에는 영상 자리를 두지 않음', async () => {
        answerWith({ ...POST, content: 'https://example.com 참고' })
        renderPage()

        expect(await screen.findByRole('link', { name: 'https://example.com(새 창)' })).toBeInTheDocument()
        expect(screen.queryByRole('button', { name: /영상 재생/ })).toBeNull()
    })
})

describe('PostDetailPage 읽는 순서', () => {
    it('작성자 → 제목 → 본문 → 첨부 곡 → 날짜·집계 → 반응 → 댓글 순서로 놓임', async () => {
        answerWith({ ...POST, songId: 6, songTitle: 'Wonderwall', songArtist: 'Oasis', songItunesTrackId: 1525933490 })
        renderPage()
        const order = [
            await screen.findByText(AUTHOR.username),
            screen.getByRole('heading', { level: 1, name: '원래 제목' }),
            screen.getByText('원래 본문'),
            screen.getByRole('link', { name: 'Wonderwall' }),
            screen.getByText(/좋아요 0 · 댓글 0/),
            screen.getByRole('button', { name: '게시글 좋아요 0' }),
            screen.getByRole('textbox', { name: '댓글' }),
        ]

        order.slice(1).forEach((node, index) => {
            expect(order[index].compareDocumentPosition(node) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
        })
    })
})

describe('PostDetailPage 작성자 줄의 시간', () => {
    afterEach(() => { vi.useRealTimers() })

    it.each([
        ['일주일 안이면 상대 시간을 보이고', '2026-12-02T10:00:00', '1일 전'],
        ['지나면 아래 집계 줄의 날짜와 겹치지 않게 뺌', '2026-12-20T10:00:00', null],
    ])('%s', async (_, now, shown) => {
        vi.useFakeTimers({ toFake: ['Date'], now: new Date(now) })
        answerWith(POST)
        const { container } = renderPage()
        await screen.findByRole('heading', { level: 1, name: '원래 제목' })

        const times = [...container.querySelectorAll('article time')].map((node) => node.textContent)
        expect(times).toEqual(shown ? [shown, '2026.12.01 10:00'] : ['2026.12.01 10:00'])
    })
})

describe('PostDetailPage 댓글로 이어지기', () => {
    const OTHER = { id: 9, username: 'other' }

    beforeEach(() => {
        api.get.mockReset()
        api.post.mockReset()
        answerWith(POST)
    })

    it('반응 줄의 댓글을 누르면 바로 아래 입력칸으로 초점을 옮김', async () => {
        const { events } = renderPage(OTHER)

        await events.click(await screen.findByRole('link', { name: '댓글 0개 보기' }))

        expect(screen.getByRole('textbox', { name: '댓글' })).toHaveFocus()
    })

    it('입력 안내는 작성자 이름으로 권하고, 내 글이거나 탈퇴한 회원의 글이면 일반 안내', async () => {
        const first = renderPage(OTHER)
        expect(await screen.findByPlaceholderText('june_notes님에게 댓글 남기기')).toBeInTheDocument()
        first.unmount()

        const second = renderPage(AUTHOR)
        expect(await screen.findByPlaceholderText('댓글을 입력해 주세요')).toBeInTheDocument()
        second.unmount()

        answerWith({ ...POST, userId: null, username: null })
        renderPage(OTHER)
        expect(await screen.findByPlaceholderText('댓글을 입력해 주세요')).toBeInTheDocument()
    })
})

describe('PostDetailPage 작성자 팔로우', () => {
    const OTHER = { id: 9, username: 'other' }

    beforeEach(() => {
        api.get.mockReset()
        api.post.mockReset()
        api.put.mockReset()
    })

    it('팔로우를 누르면 바로 팔로잉으로 바뀌고, 이미 팔로우한 작성자는 팔로잉으로 시작', async () => {
        api.put.mockResolvedValue({})
        answerWith({ ...POST, followedByMe: false })
        const { events, unmount } = renderPage(OTHER)
        await events.click(await screen.findByRole('button', { name: '팔로우, june_notes' }))
        expect(api.put).toHaveBeenCalledWith('/api/users/7/follow')
        expect(screen.getByRole('button', { name: '팔로잉, june_notes' })).toBeInTheDocument()
        unmount()

        answerWith({ ...POST, followedByMe: true })
        renderPage(OTHER)
        expect(await screen.findByRole('button', { name: '팔로잉, june_notes' })).toBeInTheDocument()
    })

    it('좋아요가 실패해 되돌아가도 그 사이 바꾼 팔로우는 그대로', async () => {
        api.put.mockResolvedValue({})
        let failLike
        api.post.mockReturnValue(new Promise((_, reject) => { failLike = reject }))
        answerWith({ ...POST, followedByMe: false })
        const { events } = renderPage(OTHER)
        await events.click(await screen.findByRole('button', { name: '게시글 좋아요 0' }))
        await events.click(screen.getByRole('button', { name: '팔로우, june_notes' }))

        failLike(new Error('Network Error'))

        expect(await screen.findByText('좋아요를 반영하지 못했습니다. 잠시 후 다시 시도해 주세요.')).toBeInTheDocument()
        expect(screen.getByRole('button', { name: '게시글 좋아요 0' })).toBeInTheDocument()
        expect(screen.getByRole('button', { name: '팔로잉, june_notes' })).toBeInTheDocument()
    })

    it('비로그인은 로그인 화면으로 보내고, 내 글과 탈퇴한 작성자에는 단추가 없음', async () => {
        answerWith(POST)
        const guest = renderPage(null)
        await guest.events.click(await screen.findByRole('button', { name: '팔로우, june_notes' }))
        expect(guest.getLocation().pathname).toBe('/login')
        guest.unmount()

        const mine = renderPage()
        await screen.findByRole('article')
        expect(screen.queryByRole('button', { name: /팔로우/ })).toBeNull()
        mine.unmount()

        answerWith({ ...POST, username: '탈퇴한 사용자' })
        renderPage(OTHER)
        await screen.findByRole('article')
        expect(screen.queryByRole('button', { name: /팔로우/ })).toBeNull()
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

    it('곡만 빼도 고친 것으로 보고, 저장하면 곡을 뺀 글로 바뀜', async () => {
        const withSong = { ...POST, songId: 6, songTitle: 'Wonderwall', songArtist: 'Oasis', songItunesTrackId: 1525933490 }
        answerWith(withSong)
        api.put.mockReset()
        api.put.mockResolvedValue({ data: POST })
        const { events } = renderPage()

        await openMenu(events, '수정')
        expect(screen.getByRole('button', { name: '곡 바꾸기' })).toBeInTheDocument()
        await events.click(screen.getByRole('button', { name: '첨부한 곡 빼기' }))
        await events.click(screen.getByRole('button', { name: '취소' }))
        expect(screen.getByRole('heading', { name: '고친 내용을 버리시겠습니까?' })).toBeInTheDocument()
        await events.click(screen.getByRole('button', { name: '계속 수정' }))
        await events.click(screen.getByRole('button', { name: '저장' }))

        expect(api.put).toHaveBeenCalledWith('/api/board/3', { title: POST.title, content: POST.content, removeSong: true })
        expect(await screen.findByRole('heading', { level: 1, name: '원래 제목' })).toBeInTheDocument()
        expect(screen.queryByText('Wonderwall')).toBeNull()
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
