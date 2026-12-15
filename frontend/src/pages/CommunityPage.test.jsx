import { screen, waitFor, within } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import api from '../api/axios'
import { clearListSnapshots } from '../hooks/useListSnapshot'
import { shake } from '../utils/kick'
import { renderWithProviders } from '../test/render'
import CommunityPage from './CommunityPage'

vi.mock('../api/axios', () => ({ default: { get: vi.fn(), post: vi.fn(), put: vi.fn(), delete: vi.fn() } }))
vi.mock('../utils/kick', () => ({ kick: vi.fn(), shake: vi.fn() }))

const ME = { id: 7, username: 'listener' }
const POSTS = [
    {
        id: 501, title: '요즘 이 곡만 반복해서 듣고 있어요', content: '출근길에 우연히 나왔는데 그대로 한 시간을 반복했습니다.',
        createdAt: '2026-12-11T09:00:00', userId: 2, username: 'mellow_jin', likeCount: 9, commentCount: 3, liked: false,
        songTitle: "Can't Stop", songArtist: 'Red Hot Chili Peppers', songImageUrl: null, songItunesTrackId: 945578427, songItunesArtistId: 889780,
    },
    {
        id: 502, title: '본문 첫 줄이 제목', content: '본문 첫 줄이 제목\n둘째 줄',
        createdAt: '2026-12-10T09:00:00', userId: ME.id, username: ME.username, likeCount: 0, commentCount: 0, liked: false,
    },
]

const answer = (posts = POSTS) => api.get.mockImplementation((url) => Promise.resolve({
    data: url.startsWith('/api/board') ? { content: posts, last: true } : { content: [] },
}))

const renderPage = (user = ME) => renderWithProviders(<CommunityPage />, { route: '/community', user })
const itemOf = async (text, options) => (await screen.findByText(text, options)).closest('article')

describe('CommunityPage 피드', () => {
    beforeEach(() => {
        sessionStorage.clear()
        clearListSnapshots()
        api.get.mockReset()
        api.post.mockReset()
        api.put.mockReset()
        api.delete.mockReset()
        answer()
    })

    it('최신 탭으로 시작하고 인기 탭을 누르면 인기순으로 다시 받음', async () => {
        const { events } = renderPage()
        await itemOf('출근길에 우연히 나왔는데 그대로 한 시간을 반복했습니다.')

        expect(screen.getByRole('tab', { name: '최신' })).toHaveAttribute('aria-selected', 'true')
        expect(api.get).toHaveBeenCalledWith('/api/board?sort=createdAt,desc', expect.objectContaining({ params: { page: 0, size: 20 } }))
        await events.click(screen.getByRole('tab', { name: '인기' }))

        await waitFor(() => expect(api.get).toHaveBeenCalledWith('/api/board?sort=likeCount,desc&sort=createdAt,desc', expect.anything()))
    })

    it('정렬 알약은 화살표로도 바꾸고, 고른 정렬은 다시 들어와도 유지', async () => {
        const { events, unmount } = renderPage()
        await itemOf('출근길에 우연히 나왔는데 그대로 한 시간을 반복했습니다.')

        screen.getByRole('tab', { name: '최신' }).focus()
        await events.keyboard('{ArrowRight}')
        expect(screen.getByRole('tab', { name: '인기' })).toHaveAttribute('aria-selected', 'true')
        expect(screen.getByRole('tab', { name: '인기' })).toHaveFocus()
        unmount()

        renderPage()
        expect(await screen.findByRole('tab', { name: '인기' })).toHaveAttribute('aria-selected', 'true')
        await waitFor(() => expect(api.get).toHaveBeenLastCalledWith('/api/board?sort=likeCount,desc&sort=createdAt,desc', expect.anything()))
    })

    it('제목은 본문과 같은 글자로 시작해도 늘 보임', async () => {
        renderPage()

        expect(await screen.findByRole('heading', { name: '요즘 이 곡만 반복해서 듣고 있어요' })).toBeInTheDocument()
        expect(screen.getByRole('heading', { name: '본문 첫 줄이 제목' })).toBeInTheDocument()
    })

    it('첨부한 곡은 곡 화면 링크와 미리듣기 단추가 있는 카드', async () => {
        renderPage()
        const item = await itemOf("Can't Stop")

        expect(within(item).getByRole('link', { name: "Can't Stop" })).toHaveAttribute('href', '/songs/945578427')
        expect(within(item).getByRole('link', { name: 'Red Hot Chili Peppers' })).toHaveAttribute('href', '/artists/Red%20Hot%20Chili%20Peppers?id=889780')
        expect(within(item).getByRole('button', { name: "Can't Stop 미리듣기" })).toBeInTheDocument()
    })

    it('링크 복사는 그 글의 주소를 복사', async () => {
        const { events } = renderPage()
        const item = await itemOf('출근길에 우연히 나왔는데 그대로 한 시간을 반복했습니다.')
        const writeText = vi.spyOn(navigator.clipboard, 'writeText')

        await events.click(within(item).getByRole('button', { name: '링크 복사' }))

        expect(writeText).toHaveBeenCalledWith(`${window.location.origin}/board/501`)
    })

    it('내 글은 그 자리에서 수정하고, 삭제는 한 번 더 확인한 뒤 피드에서 뺌', async () => {
        api.put.mockResolvedValue({ data: { ...POSTS[1], title: '새 제목', content: '고친 본문' } })
        api.delete.mockResolvedValue({})
        const { events } = renderPage()
        const item = await itemOf('둘째 줄', { exact: false })

        await events.click(within(item).getByRole('button', { name: '더 보기' }))
        await events.click(screen.getByRole('menuitem', { name: '수정' }))
        const title = within(item).getByRole('textbox', { name: '제목' })
        expect(title).toHaveValue('본문 첫 줄이 제목')
        await events.clear(title)
        await events.click(within(item).getByRole('button', { name: '저장' }))
        expect(api.put).not.toHaveBeenCalled()
        expect(title).toHaveFocus()
        expect(title).toHaveAttribute('aria-invalid', 'true')
        expect(title).toHaveAttribute('placeholder', '제목을 입력해 주세요')
        expect(title).toHaveAccessibleDescription('제목을 입력해 주세요.')
        expect(within(item).getByRole('alert')).toHaveTextContent('제목을 입력해 주세요.')
        await events.type(title, '새 제목')
        expect(title).not.toHaveAttribute('aria-invalid')
        expect(within(item).queryByRole('alert')).toBeNull()
        await events.click(within(item).getByRole('button', { name: '저장' }))
        expect(api.put).toHaveBeenCalledWith('/api/board/502', { title: '새 제목', content: '본문 첫 줄이 제목\n둘째 줄' })
        expect(await screen.findByRole('heading', { name: '새 제목' })).toBeInTheDocument()

        await events.click(within(item).getByRole('button', { name: '더 보기' }))
        await events.click(screen.getByRole('menuitem', { name: '삭제' }))
        expect(api.delete).not.toHaveBeenCalled()
        await events.click(within(item).getByRole('button', { name: '삭제' }))

        expect(api.delete).toHaveBeenCalledWith('/api/board/502')
        await waitFor(() => expect(screen.queryByText('고친 본문')).toBeNull())
    })
})

describe('CommunityPage 인라인 글쓰기', () => {
    beforeEach(() => {
        sessionStorage.clear()
        clearListSnapshots()
        api.get.mockReset()
        api.post.mockReset()
        answer()
    })

    it('접힌 칸을 누르면 펼쳐지며 제목으로 가고, 제목 없이 게시하면 제목 줄을 흔들어 알린 뒤 채우면 맨 위에 더함', async () => {
        const created = { id: 900, title: 'Wonderwall만 듣는 중', content: '후렴이 좋아요', createdAt: '2026-12-12T09:00:00', userId: ME.id, username: ME.username, likeCount: 0, commentCount: 0 }
        api.post.mockResolvedValue({ data: created })
        const { events } = renderPage()
        await itemOf('출근길에 우연히 나왔는데 그대로 한 시간을 반복했습니다.')
        const title = screen.getByRole('textbox', { name: '제목', hidden: true })
        expect(title.closest('[inert]')).not.toBeNull()

        await events.click(screen.getByRole('textbox', { name: '본문' }))
        expect(title.closest('[inert]')).toBeNull()
        await waitFor(() => expect(title).toHaveFocus())
        expect(screen.getByRole('button', { name: '곡 첨부' })).toBeInTheDocument()
        expect(screen.getByRole('button', { name: '게시' })).toBeDisabled()
        await events.type(screen.getByRole('textbox', { name: '본문' }), '후렴이 좋아요')
        shake.mockClear()
        await events.click(screen.getByRole('button', { name: '게시' }))
        expect(api.post).not.toHaveBeenCalled()
        expect(shake).toHaveBeenCalledTimes(1)
        expect(shake.mock.calls[0][0]).toContainElement(title)
        expect(title).toHaveFocus()
        expect(title).toHaveAttribute('placeholder', '제목을 입력해 주세요')
        expect(title).toHaveAttribute('aria-invalid', 'true')
        expect(title).toHaveAccessibleDescription('제목을 입력해 주세요.')
        expect(screen.getByRole('alert')).toHaveTextContent('제목을 입력해 주세요.')
        await events.type(title, 'Wonderwall만 듣는 중')
        expect(screen.queryByRole('alert')).toBeNull()
        await events.click(screen.getByRole('button', { name: '게시' }))

        expect(api.post).toHaveBeenCalledWith('/api/board', { title: 'Wonderwall만 듣는 중', content: '후렴이 좋아요' })
        const items = await screen.findAllByRole('article')
        expect(items[0]).toHaveTextContent('Wonderwall만 듣는 중')
        expect(screen.getByRole('textbox', { name: '본문' })).toHaveValue('')
    })

    it('로그인 전에는 누르면 로그인 화면으로', async () => {
        const { events, getLocation } = renderPage(null)

        await events.click(await screen.findByRole('button', { name: /남겨 보세요/ }))

        expect(getLocation().pathname).toBe('/login')
    })
})
