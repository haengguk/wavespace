import { act, screen, waitFor, within } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import api from '../api/axios'
import { clearListSnapshots } from '../hooks/useListSnapshot'
import { shake } from '../utils/kick'
import { renderWithProviders } from '../test/render'
import CommunityPage from './CommunityPage'

vi.mock('../api/axios', () => ({ default: { get: vi.fn(), post: vi.fn(), put: vi.fn(), delete: vi.fn() } }))
vi.mock('../utils/kick', () => ({ kick: vi.fn(), shake: vi.fn() }))

const ME = { id: 7, username: 'listener' }
const ADMIN = { ...ME, role: 'ADMIN' }
const NOTICES = [
    { id: 602, title: 'Wavespace를 만들었습니다', commentCount: 0, createdAt: '2026-12-22T10:00:00' },
    { id: 601, title: '불편한 점은 이 글에 남겨 주세요', commentCount: 3, createdAt: '2026-12-22T09:00:00' },
]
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

const answer = (posts = POSTS, notices = []) => api.get.mockImplementation((url) => Promise.resolve({
    data: url === '/api/board/notices' ? notices : url.startsWith('/api/board') ? { content: posts, last: true } : { content: [] },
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

    it('최신순으로 시작하고 인기를 누르면 맨 위에서 인기순으로 다시 받음', async () => {
        const { events } = renderPage()
        await itemOf('출근길에 우연히 나왔는데 그대로 한 시간을 반복했습니다.')

        const sort = screen.getByRole('tablist', { name: '게시글 정렬' })
        expect(within(sort).getByRole('tab', { name: '최신' })).toHaveAttribute('aria-selected', 'true')
        expect(screen.getByRole('tabpanel', { name: '최신' })).toBeInTheDocument()
        expect(api.get).toHaveBeenCalledWith('/api/board?excludeNotices=true&sort=createdAt,desc', expect.objectContaining({ params: { page: 0, size: 20 } }))
        const scrollTo = vi.spyOn(window, 'scrollTo').mockImplementation(() => {})
        await events.click(within(sort).getByRole('tab', { name: '인기' }))

        await waitFor(() => expect(api.get).toHaveBeenCalledWith('/api/board?excludeNotices=true&sort=likeCount,desc&sort=createdAt,desc', expect.anything()))
        expect(scrollTo).toHaveBeenCalledWith(0, 0)
        scrollTo.mockRestore()
    })

    it('정렬은 화살표로도 바꾸고, 고른 정렬은 다시 들어와도 유지', async () => {
        const { events, unmount } = renderPage()
        await itemOf('출근길에 우연히 나왔는데 그대로 한 시간을 반복했습니다.')

        screen.getByRole('tab', { name: '최신' }).focus()
        await events.keyboard('{ArrowRight}')
        expect(screen.getByRole('tab', { name: '인기' })).toHaveAttribute('aria-selected', 'true')
        expect(screen.getByRole('tab', { name: '인기' })).toHaveFocus()
        unmount()

        api.get.mockClear()
        renderPage()
        expect(await screen.findByRole('tab', { name: '인기' })).toHaveAttribute('aria-selected', 'true')
        expect(api.get.mock.calls.filter(([url]) => url.startsWith('/api/board?'))).toHaveLength(1)
        await waitFor(() => expect(api.get).toHaveBeenCalledWith('/api/board?excludeNotices=true&sort=likeCount,desc&sort=createdAt,desc', expect.anything()))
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

    it('본문의 주소는 새 창 링크가 되고, 첫 YouTube 주소는 글 아래에 영상으로도 보임', async () => {
        answer([{ ...POSTS[1], content: 'https://www.youtube.com/watch?v=_TOu_1zVCUk&list=RDdB1pW4heyu0&index=3\n이거 진짜 좋음 https://example.com/a를 참고' }])
        const { container, events, getLocation } = renderPage()
        const item = await itemOf(/이거 진짜 좋음/)

        expect(within(item).getByRole('link', { name: /youtube\.com\/watch/ })).toHaveAttribute('target', '_blank')
        const link = within(item).getByRole('link', { name: 'https://example.com/a(새 창)' })
        expect(link).toHaveAttribute('href', 'https://example.com/a')
        await events.click(link)
        expect(getLocation().pathname).toBe('/community')

        expect(within(item).getByRole('button', { name: '본문 첫 줄이 제목 영상 재생' })).toBeInTheDocument()
        expect(container.querySelectorAll('img[src="https://i.ytimg.com/vi/_TOu_1zVCUk/hqdefault.jpg"]')).toHaveLength(1)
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

        await events.click(within(item).getByRole('button', { name: '게시글 메뉴' }))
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

        await events.click(within(item).getByRole('button', { name: '게시글 메뉴' }))
        await events.click(screen.getByRole('menuitem', { name: '삭제' }))
        expect(api.delete).not.toHaveBeenCalled()
        await events.click(within(item).getByRole('button', { name: '삭제' }))

        expect(api.delete).toHaveBeenCalledWith('/api/board/502')
        await waitFor(() => expect(screen.queryByText('고친 본문')).toBeNull())
    })
})

describe('CommunityPage 공지', () => {
    const noticeLinks = async () => within(await screen.findByRole('region', { name: '공지' })).getAllByRole('link')
    const menuLabels = () => screen.getAllByRole('menuitem').map((item) => item.textContent)

    beforeEach(() => {
        sessionStorage.clear()
        clearListSnapshots()
        api.get.mockReset()
        api.post.mockReset()
        api.put.mockReset()
    })

    it('공지는 받은 순서대로 글 목록 위에 제목과 댓글 수로 보이고, 정렬을 바꿔도 남음', async () => {
        answer(POSTS, NOTICES)
        const { events } = renderPage(null)

        const links = await noticeLinks()
        expect(links.map((link) => link.textContent)).toEqual(['공지Wavespace를 만들었습니다', '공지불편한 점은 이 글에 남겨 주세요댓글 3'])
        expect(links[0]).toHaveAttribute('href', '/board/602')
        const firstPost = await screen.findByRole('heading', { name: '요즘 이 곡만 반복해서 듣고 있어요' })
        expect(links[1].compareDocumentPosition(firstPost) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()

        await events.click(screen.getByRole('tab', { name: '인기' }))
        expect(await noticeLinks()).toHaveLength(2)
    })

    it('공지가 없거나 불러오지 못하면 공지 자리 없이 글만 보임', async () => {
        answer()
        const { unmount } = renderPage()
        await itemOf("Can't Stop")
        expect(screen.queryByRole('region', { name: '공지' })).toBeNull()
        unmount()

        api.get.mockImplementation((url) => (url === '/api/board/notices'
            ? Promise.reject(new Error('network'))
            : Promise.resolve({ data: url.startsWith('/api/board') ? { content: POSTS, last: true } : { content: [] } })))
        renderPage()
        expect(await itemOf("Can't Stop")).toBeInTheDocument()
        expect(screen.queryByRole('region', { name: '공지' })).toBeNull()
    })

    it('글이 먼저 도착해도 공지를 받을 때까지 골격을 두어 글이 밀려 내려가지 않음', async () => {
        let sendNotices
        api.get.mockImplementation((url) => (url === '/api/board/notices'
            ? new Promise((resolve) => { sendNotices = () => resolve({ data: NOTICES }) })
            : Promise.resolve({ data: url.startsWith('/api/board') ? { content: POSTS, last: true } : { content: [] } })))
        renderPage()
        await waitFor(() => expect(api.get).toHaveBeenCalledWith(expect.stringMatching(/^\/api\/board\?/), expect.anything()))
        await act(async () => {})
        expect(screen.queryByText("Can't Stop")).toBeNull()

        await act(async () => sendNotices())
        expect(await noticeLinks()).toHaveLength(2)
        expect(screen.getByText("Can't Stop")).toBeInTheDocument()
    })

    it('관리자는 내 글을 메뉴에서 공지로 올리고, 그 글은 피드에서 공지로 옮겨 감', async () => {
        answer()
        api.put.mockImplementation(async () => {
            answer([POSTS[0]], [{ ...NOTICES[0], id: 502, title: POSTS[1].title }])
            return {}
        })
        const { events } = renderPage(ADMIN)
        const item = await itemOf('둘째 줄', { exact: false })

        await events.click(within(item).getByRole('button', { name: '게시글 메뉴' }))
        expect(menuLabels()).toEqual(['수정', '공지로 올리기', '삭제'])
        await events.click(screen.getByRole('menuitem', { name: '공지로 올리기' }))

        expect(api.put).toHaveBeenCalledWith('/api/admin/posts/502/notice')
        expect((await noticeLinks())[0]).toHaveAttribute('href', '/board/502')
        await waitFor(() => expect(screen.queryByText('둘째 줄', { exact: false })).toBeNull())
    })

    it('공지를 올리지 못하면 이유를 그 글에 알리고 글은 그대로 둠', async () => {
        answer()
        api.put.mockRejectedValue({ response: { data: { message: '공지는 최대 3개까지 올릴 수 있습니다. 기존 공지를 먼저 내려 주세요.' } } })
        const { events } = renderPage(ADMIN)
        const item = await itemOf('둘째 줄', { exact: false })

        await events.click(within(item).getByRole('button', { name: '게시글 메뉴' }))
        await events.click(screen.getByRole('menuitem', { name: '공지로 올리기' }))

        expect(await within(item).findByText(/공지는 최대 3개까지/)).toBeInTheDocument()
        expect(screen.queryByRole('region', { name: '공지' })).toBeNull()
    })

    it('일반 회원의 메뉴에는 공지가 없고, 관리자의 남의 글 메뉴는 신고와 숨기기', async () => {
        answer()
        const { events, unmount } = renderPage()
        await events.click(within(await itemOf('둘째 줄', { exact: false })).getByRole('button', { name: '게시글 메뉴' }))
        expect(menuLabels()).toEqual(['수정', '삭제'])
        unmount()

        const admin = renderPage(ADMIN)
        await admin.events.click(within(await itemOf("Can't Stop")).getByRole('button', { name: '게시글 메뉴' }))
        expect(menuLabels()).toEqual(['신고', '숨기기'])
    })

    it('관리자가 남의 글을 숨기면 확인을 거쳐 피드에서 빠짐', async () => {
        answer()
        api.post.mockResolvedValue({})
        const { events } = renderPage(ADMIN)
        await events.click(within(await itemOf("Can't Stop")).getByRole('button', { name: '게시글 메뉴' }))
        await events.click(screen.getByRole('menuitem', { name: '숨기기' }))
        expect(api.post).not.toHaveBeenCalled()
        await events.click(screen.getByRole('button', { name: '숨기기' }))

        expect(api.post).toHaveBeenCalledWith('/api/admin/content/hide', { targetType: 'POST', targetId: 501, note: null })
        await waitFor(() => expect(screen.queryByText("Can't Stop")).toBeNull())
        expect(screen.getByText('게시글을 숨겼습니다.')).toBeInTheDocument()
        expect(screen.getByText('둘째 줄', { exact: false })).toBeInTheDocument()
    })

    it('작성칸에서 공지로 올리면 피드가 아니라 공지 줄에 나타남', async () => {
        answer()
        api.post.mockImplementation(async () => {
            answer(POSTS, [NOTICES[0]])
            return { data: { id: 602, title: NOTICES[0].title, content: '본문', notice: true, createdAt: NOTICES[0].createdAt } }
        })
        const { events } = renderPage(ADMIN)
        await itemOf("Can't Stop")

        await events.click(screen.getByRole('textbox', { name: '본문' }))
        await events.type(screen.getByRole('textbox', { name: '제목' }), NOTICES[0].title)
        await events.type(screen.getByRole('textbox', { name: '본문' }), '본문')
        await events.click(screen.getByRole('button', { name: '공지로 올리기' }))
        await events.click(screen.getByRole('button', { name: '공지 올리기' }))

        expect(await noticeLinks()).toHaveLength(1)
        expect(screen.queryByRole('heading', { name: NOTICES[0].title })).toBeNull()
        expect(screen.getByRole('heading', { name: '요즘 이 곡만 반복해서 듣고 있어요' })).toBeInTheDocument()
    })
})

describe('CommunityPage 스레드 모양', () => {
    beforeEach(() => {
        sessionStorage.clear()
        clearListSnapshots()
        api.get.mockReset()
        answer()
    })

    it('댓글이 있는 글에만 아바타 아래로 이어지는 선을 그림', async () => {
        renderPage()
        const withReplies = await itemOf("Can't Stop")
        const alone = screen.getByRole('heading', { name: '본문 첫 줄이 제목' }).closest('article')

        expect(withReplies.firstElementChild.lastElementChild).toHaveClass('flex-1')
        expect(alone.firstElementChild.children).toHaveLength(1)
    })

    it('첨부 곡의 미리듣기는 멈춰 있을 때도 검정', async () => {
        renderPage()
        const item = await itemOf("Can't Stop")

        expect(within(item).getByRole('button', { name: "Can't Stop 미리듣기" })).toHaveClass('bg-mb-accent')
    })

    it('정렬 줄의 글쓰기는 작성칸을 펼치고, 취소하면 그 단추로 초점 복귀', async () => {
        const { events } = renderPage()
        await itemOf("Can't Stop")
        const write = screen.getAllByRole('button', { name: '글쓰기' })[0]

        await events.click(write)
        expect(screen.getByRole('textbox', { name: '제목' })).toHaveFocus()
        await events.click(screen.getByRole('button', { name: '취소' }))

        expect(write).toHaveFocus()
    })
})

describe('CommunityPage 오른쪽 칸', () => {
    const MENTIONED = [{ songId: 6, itunesTrackId: 1525933490, title: 'Wonderwall', artist: 'Oasis', imageUrl: null, authorCount: 3, postCount: 4 }]
    const PICKS = [{ id: 8, itunesTrackId: 1065973699, title: 'Yellow', artist: 'Coldplay', imageUrl: null }]
    const answerSidebar = (mentioned) => api.get.mockImplementation((url) => {
        if (url.startsWith('/api/board/popular-songs')) return mentioned instanceof Error ? Promise.reject(mentioned) : Promise.resolve({ data: mentioned })
        if (url.startsWith('/api/songs/featured')) return Promise.resolve({ data: { kind: 'RECOMMENDED', songs: PICKS } })
        return Promise.resolve({ data: { content: url.startsWith('/api/board') ? POSTS : [], last: true } })
    })

    beforeEach(() => {
        sessionStorage.clear()
        clearListSnapshots()
        api.get.mockReset()
        const list = window.matchMedia
        vi.spyOn(window, 'matchMedia').mockImplementation((query) => (query === '(min-width: 1024px)' ? { ...list(query), matches: true, addEventListener: () => {}, removeEventListener: () => {} } : list(query)))
    })
    afterEach(() => { vi.restoreAllMocks() })

    it('최근 30일에 많이 언급된 곡과 글 수를 보이고, 추천 곡은 받지 않음', async () => {
        answerSidebar(MENTIONED)
        renderPage()
        const aside = await screen.findByRole('complementary', { name: '커뮤니티 둘러보기' })

        expect(await within(aside).findByRole('heading', { name: '요즘 많이 언급된 곡' })).toBeInTheDocument()
        expect(within(aside).getByText('최근 30일')).toBeInTheDocument()
        expect(within(aside).getByRole('link', { name: 'Wonderwall' })).toHaveAttribute('href', '/songs/1525933490')
        expect(within(aside).getByText('글 4')).toBeInTheDocument()
        expect(api.get.mock.calls.some(([url]) => url.startsWith('/api/songs/featured'))).toBe(false)
    })

    it.each([
        ['비어 있으면', []],
        ['불러오지 못하면', new Error('Network Error')],
    ])('많이 언급된 곡이 %s 추천 곡으로 채움', async (_, mentioned) => {
        answerSidebar(mentioned)
        renderPage()

        expect(await screen.findByRole('heading', { name: 'Wavespace 추천 곡' })).toBeInTheDocument()
        expect(screen.getByRole('link', { name: 'Yellow' })).toHaveAttribute('href', '/songs/1065973699')
        expect(screen.queryByRole('link', { name: 'Wavespace 추천 곡 모두 보기' })).toBeNull()
        expect(screen.queryByRole('heading', { name: '요즘 많이 언급된 곡' })).toBeNull()
    })
})

describe('CommunityPage 글 수정의 첨부 곡', () => {
    const MINE = { ...POSTS[0], userId: ME.id, username: ME.username }
    const SONG = { trackId: 1440843974, trackName: 'Hotline Bling', artistName: 'Drake', artworkUrl100: null }

    beforeEach(() => {
        sessionStorage.clear()
        clearListSnapshots()
        api.get.mockReset()
        api.put.mockReset()
        api.get.mockImplementation((url) => Promise.resolve({
            data: url.startsWith('/api/board') ? { content: [MINE], last: true } : url === '/api/music/search' ? [SONG] : { content: [] },
        }))
    })

    const openEdit = async (events) => {
        const item = await itemOf("Can't Stop")
        await events.click(within(item).getByRole('button', { name: '게시글 메뉴' }))
        await events.click(screen.getByRole('menuitem', { name: '수정' }))
        return item
    }

    it('곡을 빼고 저장하면 곡 없는 글이 됨', async () => {
        api.put.mockResolvedValue({ data: { ...MINE, songTitle: null, songArtist: null, songItunesTrackId: null } })
        const { events } = renderPage()
        const item = await openEdit(events)

        await events.click(within(item).getByRole('button', { name: '첨부한 곡 빼기' }))
        expect(within(item).getByRole('button', { name: '곡 첨부' })).toBeInTheDocument()
        await events.click(within(item).getByRole('button', { name: '저장' }))

        expect(api.put).toHaveBeenCalledWith('/api/board/501', { title: MINE.title, content: MINE.content, removeSong: true })
        await waitFor(() => expect(within(item).queryByRole('button', { name: '저장' })).toBeNull())
        expect(within(item).queryByText("Can't Stop")).toBeNull()
    })

    it('다른 곡으로 바꾸면 그 곡을 함께 보내고, 고른 뒤 본문으로 초점을 옮김', async () => {
        api.put.mockResolvedValue({ data: { ...MINE, songTitle: SONG.trackName, songArtist: SONG.artistName, songItunesTrackId: SONG.trackId } })
        const { events } = renderPage()
        const item = await openEdit(events)

        await events.click(within(item).getByRole('button', { name: '곡 바꾸기' }))
        await events.type(screen.getByRole('textbox', { name: '곡 검색' }), 'hotline')
        await events.click(await screen.findByRole('button', { name: /Hotline Bling/ }))
        expect(screen.queryByRole('dialog')).toBeNull()
        expect(within(item).getByRole('textbox', { name: '본문' })).toHaveFocus()
        await events.click(within(item).getByRole('button', { name: '저장' }))

        expect(api.put).toHaveBeenCalledWith('/api/board/501', expect.objectContaining({ itunesTrackId: SONG.trackId, songTitle: SONG.trackName }))
        expect(await within(item).findByRole('link', { name: 'Hotline Bling' })).toHaveAttribute('href', `/songs/${SONG.trackId}`)
    })

    it('곡을 건드리지 않으면 곡 필드를 보내지 않음', async () => {
        api.put.mockResolvedValue({ data: MINE })
        const { events } = renderPage()
        const item = await openEdit(events)

        await events.click(within(item).getByRole('button', { name: '저장' }))

        expect(api.put).toHaveBeenCalledWith('/api/board/501', { title: MINE.title, content: MINE.content })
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

    it('접힌 칸을 누르면 펼쳐지며 제목으로 가고, 제목 없이 올리면 제목 줄을 흔들어 알린 뒤 채우면 맨 위에 더함', async () => {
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
        expect(screen.getByRole('button', { name: '올리기' })).toBeEnabled()
        await events.type(screen.getByRole('textbox', { name: '본문' }), '후렴이 좋아요')
        shake.mockClear()
        await events.click(screen.getByRole('button', { name: '올리기' }))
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
        await events.click(screen.getByRole('button', { name: '올리기' }))

        expect(api.post).toHaveBeenCalledWith('/api/board', { title: 'Wonderwall만 듣는 중', content: '후렴이 좋아요' })
        const items = await screen.findAllByRole('article')
        expect(items[0]).toHaveTextContent('Wonderwall만 듣는 중')
        expect(screen.getByRole('textbox', { name: '본문' })).toHaveValue('')
    })

    it('로그인 전에는 누르면 로그인 화면으로', async () => {
        const { events, getLocation } = renderPage(null)

        await events.click(await screen.findByRole('button', { name: '지금 무엇을 듣고 계신가요?' }))

        expect(getLocation().pathname).toBe('/login')
    })
})
