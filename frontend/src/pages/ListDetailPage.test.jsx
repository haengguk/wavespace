import { screen, waitFor, within } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import api from '../api/axios'
import { renderWithProviders } from '../test/render'
import ListDetailPage from './ListDetailPage'

vi.mock('../api/axios', () => ({ default: { get: vi.fn(), post: vi.fn(), delete: vi.fn() } }))
vi.mock('../utils/media', async (importOriginal) => ({
    ...await importOriginal(),
    mediaUrl: (path) => (path ? `https://media.test/${path}` : null),
}))

const OWNER = { id: 1, username: 'me' }

const emptyList = (overrides) => ({
    id: 7,
    title: '빈 리스트',
    description: '',
    owner: OWNER,
    items: [],
    itemCount: 0,
    likeCount: 0,
    commentCount: 0,
    liked: false,
    ranked: false,
    private: false,
    updatedAt: '2026-12-10T10:00:00',
    ...overrides,
})

const sampleItem = (id) => ({
    itemId: id,
    position: id,
    type: 'SONG',
    title: `곡 ${id}`,
    artist: '아티스트',
    imageUrl: '',
    releaseYear: 2024,
    genre: 'Rock',
})

const serve = (list) => {
    api.get.mockImplementation((url) => Promise.resolve({
        data: url === '/api/lists/7' ? list : { content: [], last: true, totalElements: 0 },
    }))
}

const renderPage = () => renderWithProviders(<ListDetailPage />, { route: '/lists/7', path: '/lists/:listId', user: OWNER })

describe('ListDetailPage 빈 리스트 안내', () => {
    beforeEach(() => {
        api.get.mockReset()
    })

    it('공개 리스트는 항목을 담으면 공개된다고 안내', async () => {
        serve(emptyList())
        renderPage()

        expect(await screen.findByText('아직 담긴 항목이 없습니다')).toBeInTheDocument()
        expect(screen.getByText(/곡이나 앨범을 담으면 모두에게 공개됩니다/)).toBeInTheDocument()
    })

    it('비공개 리스트는 담아도 나만 볼 수 있다고 안내하고 공개된다고 말하지 않음', async () => {
        serve(emptyList({ private: true }))
        renderPage()

        expect(await screen.findByText('비공개 리스트라 곡이나 앨범을 담아도 나만 볼 수 있습니다.')).toBeInTheDocument()
        expect(screen.queryByText(/모두에게 공개됩니다/)).not.toBeInTheDocument()
    })
})

describe('ListDetailPage 상세 구성', () => {
    const originalShare = navigator.share

    beforeEach(() => {
        api.get.mockReset()
    })

    afterEach(() => {
        Object.defineProperty(navigator, 'share', { value: originalShare, configurable: true, writable: true })
    })

    it('공유 API가 있으면 머리에 공유를 두되 넓은 화면은 링크 복사만, 설명은 3줄로 접음', async () => {
        Object.defineProperty(navigator, 'share', { value: vi.fn(), configurable: true, writable: true })
        serve(emptyList({
            title: '출근길에 듣기 좋은 곡',
            description: '설명 본문입니다.',
            items: [sampleItem(1)],
            itemCount: 1,
        }))
        renderPage()

        const head = await screen.findByRole('region', { name: '리스트 정보' })
        expect(within(head).getByRole('button', { name: '링크 복사' }).closest('.max-lg\\:hidden')).not.toBeNull()
        expect(within(head).getByRole('button', { name: '공유' }).closest('.lg\\:hidden')).not.toBeNull()
        expect(screen.getByText('설명 본문입니다.')).toHaveClass('line-clamp-3')
        expect(screen.queryByRole('navigation', { name: '리스트 항목 페이지' })).not.toBeInTheDocument()
    })

    it.each([
        ['색 머리', null],
        ['배너 아래 흰 머리', 'lists/7.webp'],
    ])('%s는 제목 → 작성자·날짜·개수 → 순위·비공개 → 설명 → 좋아요 순서이고 설명의 줄바꿈을 살림', async (_, bannerPath) => {
        serve(emptyList({
            title: '출근길에 듣기 좋은 곡',
            description: '첫 줄\n둘째 줄',
            bannerPath,
            ranked: true,
            private: true,
            items: [sampleItem(1)],
            itemCount: 1,
        }))
        renderPage()

        const title = await screen.findByRole('heading', { level: 1, name: '출근길에 듣기 좋은 곡' })
        const description = screen.getByText(/첫 줄/)
        const inOrder = [
            title,
            screen.getByRole('link', { name: 'me' }),
            screen.getByText(/2026\.12\.10/),
            screen.getByText('항목 1개'),
            screen.getByText('순위 리스트'),
            screen.getByText('비공개'),
            description,
            screen.getByRole('button', { name: '리스트 좋아요 0개' }),
        ]
        inOrder.slice(1).forEach((element, index) => {
            expect(inOrder[index].compareDocumentPosition(element) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
        })
        expect(description.textContent).toBe('첫 줄\n둘째 줄')
        expect(description).toHaveClass('whitespace-pre-wrap')
        // 배너가 있으면 커버 색 머리를 쓰지 않음
        expect(screen.queryByRole('img', { name: /배너$/ }) === null).toBe(bannerPath === null)
        expect(screen.queryByRole('region', { name: '리스트 정보' }) === null).toBe(bannerPath !== null)
    })
})

describe('ListDetailPage 더 보기 메뉴와 아래쪽 구성', () => {
    const OTHER = { id: 99, username: 'other' }
    const open = (user) => renderWithProviders(<ListDetailPage />, { route: '/lists/7', path: '/lists/:listId', user })

    beforeEach(() => {
        api.get.mockReset()
        api.delete.mockReset()
    })

    it('내 리스트는 수정·삭제, 남의 리스트는 신고, 로그인 전에는 메뉴가 없음', async () => {
        serve(emptyList({ items: [sampleItem(1)], itemCount: 1 }))
        const mine = open(OWNER)
        await mine.events.click(await screen.findByRole('button', { name: '더 보기' }))
        expect(screen.getAllByRole('menuitem').map((item) => item.textContent)).toEqual(['수정', '삭제'])
        await mine.events.click(screen.getByRole('menuitem', { name: '수정' }))
        expect(mine.getLocation().pathname).toBe('/lists/7/edit')
        mine.unmount()

        const other = open(OTHER)
        await other.events.click(await screen.findByRole('button', { name: '더 보기' }))
        await other.events.click(screen.getByRole('menuitem', { name: '신고' }))
        expect(screen.getByRole('heading', { name: '콘텐츠 신고' })).toBeInTheDocument()
        other.unmount()

        open(null)
        expect(await screen.findByRole('region', { name: '리스트 정보' })).toBeInTheDocument()
        expect(screen.queryByRole('button', { name: '더 보기' })).not.toBeInTheDocument()
    })

    it('삭제는 확인을 거치고 취소하면 초점이 메뉴 단추로 돌아옴', async () => {
        serve(emptyList({ items: [sampleItem(1)], itemCount: 1 }))
        api.delete.mockResolvedValue({})
        const { events, getLocation } = open(OWNER)
        const ask = async () => {
            await events.click(await screen.findByRole('button', { name: '더 보기' }))
            await events.click(screen.getByRole('menuitem', { name: '삭제' }))
        }

        await ask()
        expect(api.delete).not.toHaveBeenCalled()
        await events.click(screen.getByRole('button', { name: '취소' }))
        expect(screen.getByRole('button', { name: '더 보기' })).toHaveFocus()

        await ask()
        await events.click(screen.getByRole('button', { name: '삭제' }))
        expect(api.delete).toHaveBeenCalledWith('/api/lists/7')
        await waitFor(() => expect(getLocation().pathname).toBe('/lists'))
    })

    it('관리자가 남의 리스트를 숨기면 리스트 목록으로 나감', async () => {
        serve(emptyList({ items: [sampleItem(1)], itemCount: 1 }))
        api.post.mockResolvedValue({})
        const { events, getLocation } = open({ ...OTHER, role: 'ADMIN' })

        await events.click(await screen.findByRole('button', { name: '더 보기' }))
        await events.click(screen.getByRole('menuitem', { name: '숨기기' }))
        await events.click(screen.getByRole('button', { name: '숨기기' }))

        expect(api.post).toHaveBeenCalledWith('/api/admin/content/hide', { targetType: 'LIST', targetId: 7, note: null })
        await waitFor(() => expect(getLocation().pathname).toBe('/lists'))
    })

    it('작성자의 다른 리스트는 댓글 아래에 작성자 이름 없이 두고, 지금 리스트는 뺌', async () => {
        const row = (id, title) => ({ id, title, description: '', ranked: false, private: false, itemCount: 2, likeCount: 0, commentCount: 0, previewImages: [], owner: OWNER })
        api.get.mockImplementation((url) => Promise.resolve({
            data: url === '/api/lists/7'
                ? emptyList({ items: [sampleItem(1)], itemCount: 1 })
                : { content: url.startsWith('/api/users/1/lists') ? [row(7, '빈 리스트'), row(3, '나의 list')] : [], last: true },
        }))
        open(OTHER)

        const others = await screen.findByRole('region', { name: 'me님의 다른 리스트' })
        const link = await within(others).findByRole('link', { name: '나의 list' })
        expect(link).toHaveAttribute('href', '/lists/3')
        expect(within(others).getAllByRole('listitem')).toHaveLength(1)
        expect(within(others).queryByRole('link', { name: 'me' })).not.toBeInTheDocument()
        const comments = screen.getByRole('region', { name: /^댓글/ })
        expect(within(comments).getByRole('heading', { name: /^댓글/ })).not.toHaveClass('sr-only')
        expect(within(comments).getByPlaceholderText('me님에게 댓글 남기기')).toBeInTheDocument()
        expect(comments.compareDocumentPosition(others) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
    })
})

describe('ListDetailPage 격자 번호 배지와 미리듣기', () => {
    const playable = (id) => ({ ...sampleItem(id), itunesId: 1000 + id })

    beforeEach(() => {
        api.get.mockReset()
    })

    it('순위가 아닌 리스트는 번호 없이 커버와 미리듣기 단추, 메모를 둠', async () => {
        serve(emptyList({ items: [{ ...playable(1), note: '첫 곡은 크게' }, playable(2)], itemCount: 2 }))
        renderPage()

        expect(await screen.findByRole('button', { name: '곡 1 미리듣기' })).toBeInTheDocument()
        expect(screen.getByText('첫 곡은 크게')).toBeInTheDocument()
        expect(screen.getByRole('link', { name: /^곡 1/ })).toBeInTheDocument()
        expect(screen.queryByText('1위', { exact: false })).not.toBeInTheDocument()
    })

    it('순위 리스트도 격자로 열고 번호를 순위로 읽음', async () => {
        serve(emptyList({ items: [playable(1)], itemCount: 1, ranked: true }))
        renderWithProviders(<ListDetailPage />, { route: '/lists/7', path: '/lists/:listId', user: OWNER })

        expect(await screen.findByText('1위', { exact: false })).toBeInTheDocument()
        expect(screen.getByRole('button', { name: '곡 1 미리듣기' })).toBeInTheDocument()
    })

    it('다른 정렬로 바꾸면 번호를 숨김', async () => {
        serve(emptyList({ items: [playable(1), playable(2)], itemCount: 2, ranked: true }))
        renderWithProviders(<ListDetailPage />, { route: '/lists/7?sort=title', path: '/lists/:listId', user: OWNER })

        expect(await screen.findByRole('button', { name: '곡 1 미리듣기' })).toBeInTheDocument()
        expect(screen.queryByText('1위', { exact: false })).not.toBeInTheDocument()
    })
})

describe('ListDetailPage 정렬과 필터', () => {
    const items = [
        { ...sampleItem(1), itunesId: 1, releaseYear: 1997, genre: 'Rock' },
        { ...sampleItem(2), itunesId: 2, releaseYear: 2015, genre: 'Pop' },
        { ...sampleItem(3), itunesId: 3, type: 'ALBUM', title: '앨범 3', releaseYear: 2018, genre: 'Pop' },
    ]
    const open = (query = '') => renderWithProviders(<ListDetailPage />, { route: `/lists/7${query}`, path: '/lists/:listId', user: OWNER })
    const pills = () => screen.getAllByRole('combobox').map((pill) => pill.getAttribute('aria-label'))

    beforeEach(() => {
        api.get.mockReset()
        serve(emptyList({ items, itemCount: 3 }))
    })

    it('항목이 적어도 정렬·종류·장르·발매 연도를 다른 목록과 같은 알약으로 늘 보임', async () => {
        open()

        expect(await screen.findByRole('combobox', { name: '정렬 리스트 순서' })).toHaveTextContent(/^리스트 순서$/)
        expect(pills()).toEqual(['정렬 리스트 순서', '종류 전체', '장르 전체', '발매 연도 전체'])
        expect(screen.getByRole('combobox', { name: '종류 전체' })).toHaveTextContent(/^종류$/)
        expect(screen.queryByRole('button', { name: '필터 초기화' })).toBeNull()
    })

    it('고르면 바로 반영해 주소와 개수에 남기고, 초기화하면 정렬은 두고 필터만 지움', async () => {
        const { events, getLocation } = open('?sort=title')

        await events.click(await screen.findByRole('combobox', { name: '발매 연도 전체' }))
        await events.click(screen.getByRole('option', { name: '2010년대' }))
        expect(getLocation().search).toBe('?sort=title&year=2010s')
        expect(screen.getByRole('combobox', { name: '발매 연도 2010년대' })).toHaveClass('bg-mb-accent')
        expect(screen.getByText('3개 중 2개')).toHaveAttribute('role', 'status')
        expect(screen.queryByRole('link', { name: /^곡 1/ })).toBeNull()

        await events.click(screen.getByRole('button', { name: '필터 초기화' }))
        expect(getLocation().search).toBe('?sort=title')
        expect(screen.getByRole('combobox', { name: '정렬 제목순' })).toHaveFocus()
        expect(screen.queryByText(/개 중/)).toBeNull()
    })

    it('주소로 바로 들어와 보기 방식과 필터를 바꾼 뒤에도 뒤로는 앱 밖이 아니라 리스트 목록으로 감', async () => {
        const { events, getLocation } = open()

        await events.click(await screen.findByRole('button', { name: '목록으로 보기' }))
        await events.click(screen.getByRole('combobox', { name: '발매 연도 전체' }))
        await events.click(screen.getByRole('option', { name: '2010년대' }))
        expect(getLocation().search).toBe('?view=rows&year=2010s')

        await events.click(screen.getByRole('button', { name: '리스트' }))
        expect(getLocation().pathname).toBe('/lists')
    })

    it('전체로 되돌리면 주소에서 빠지고, 맞는 항목이 없으면 안내를 보임', async () => {
        const { events, getLocation } = open('?type=ARTIST')

        expect(await screen.findByText('조건에 맞는 항목이 없습니다')).toBeInTheDocument()
        await events.click(screen.getByRole('combobox', { name: '종류 아티스트' }))
        await events.click(screen.getByRole('option', { name: '전체' }))
        expect(getLocation().search).toBe('')
        expect(screen.getByRole('link', { name: /^곡 1/ })).toBeInTheDocument()
    })
})
